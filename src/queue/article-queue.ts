import type { DbPool } from "../db/pool.js";
import type { ArticleMetadata, ArticleTask } from "../types.js";

interface ArticleRow {
  _id: string;
  title: string;
  link: string;
  published_date: Date | null;
  category: string;
  status: ArticleTask["status"];
  retry_count: number;
}

function mapTask(row: ArticleRow): ArticleTask {
  return {
    _id: row._id,
    title: row.title,
    link: row.link,
    publishedDate: row.published_date,
    category: row.category,
    status: row.status,
    retryCount: row.retry_count
  };
}

export class ArticleQueue {
  constructor(private readonly pool: DbPool) {}

  async enqueueMany(articles: ArticleMetadata[]): Promise<number> {
    if (articles.length === 0) {
      return 0;
    }

    const values: unknown[] = [];
    const placeholders = articles.map((article, index) => {
      const offset = index * 6;
      const embeddingStr = article.embedding ? `[${article.embedding.join(",")}]` : null;
      values.push(
        article._id,
        article.title,
        article.link,
        article.publishedDate,
        article.category,
        embeddingStr
      );
      return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6})`;
    });

    const result = await this.pool.query(
      `
        INSERT INTO articles (_id, title, link, published_date, category, title_desc_embedding)
        VALUES ${placeholders.join(", ")}
        ON CONFLICT (_id) DO NOTHING
      `,
      values
    );

    return result.rowCount ?? 0;
  }

  async claimNext(): Promise<ArticleTask | null> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      const result = await client.query<ArticleRow>(`
        SELECT _id, title, link, published_date, category, status, retry_count
        FROM articles
        WHERE status = 'PENDING'
        ORDER BY published_date NULLS LAST, created_at
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `);

      const row = result.rows[0];
      if (!row) {
        await client.query("COMMIT");
        return null;
      }

      const updated = await client.query<ArticleRow>(
        `
          UPDATE articles
          SET status = 'PROCESSING', updated_at = NOW()
          WHERE _id = $1
          RETURNING _id, title, link, published_date, category, status, retry_count
        `,
        [row._id]
      );

      await client.query("COMMIT");
      return mapTask(updated.rows[0]);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async completeTask(id: string, articleContent: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'COMPLETED',
            article_content = $2,
            scraped_at = NOW(),
            last_error = NULL,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [id, articleContent]
    );
  }

  async requeueTask(id: string, error: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'PENDING',
            retry_count = retry_count + 1,
            last_error = $2,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [id, error]
    );
  }

  async failTask(id: string, error: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'FAILED',
            retry_count = retry_count + 1,
            last_error = $2,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [id, error]
    );
  }

  async getLatestPublishedDate(category: string, publisher: string): Promise<Date | null> {
    const publisherPrefix = `${publisher}_%`;
    const result = await this.pool.query(
      `
        SELECT MAX(published_date) as max_date
        FROM articles
        WHERE category = $1 AND _id LIKE $2
      `,
      [category, publisherPrefix]
    );
    const maxDate = result.rows[0]?.max_date;
    return maxDate ? new Date(maxDate) : null;
  }

  async getHighestSimilarity(
    embedding: number[],
    daysLimit = 2
  ): Promise<{ similarity: number; title: string | null; link: string | null }> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const result = await this.pool.query(
      `
        SELECT title, link, (1 - (title_desc_embedding <=> $1)) AS similarity
        FROM articles
        WHERE created_at >= NOW() - ($2 * INTERVAL '1 day')
          AND title_desc_embedding IS NOT NULL
        ORDER BY title_desc_embedding <=> $1
        LIMIT 1
      `,
      [embeddingStr, daysLimit]
    );

    const row = result.rows[0];
    if (!row) {
      return { similarity: 0, title: null, link: null };
    }
    return {
      similarity: row.similarity !== undefined && row.similarity !== null ? Number(row.similarity) : 0,
      title: row.title,
      link: row.link
    };
  }

  async exists(id: string): Promise<boolean> {
    const result = await this.pool.query(
      "SELECT 1 FROM articles WHERE _id = $1",
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  }
}
