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
  ai_retry_count: number;
  ai_execution_note?: string | null;
  article_content?: string | null;
}

function mapTask(row: ArticleRow): ArticleTask {
  return {
    _id: row._id,
    title: row.title,
    link: row.link,
    publishedDate: row.published_date,
    category: row.category,
    status: row.status,
    retryCount: row.retry_count,
    aiRetryCount: row.ai_retry_count,
    aiExecutionNote: row.ai_execution_note,
    articleContent: row.article_content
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
        SELECT _id, title, link, published_date, category, status, retry_count, ai_retry_count, ai_execution_note, article_content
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
          RETURNING _id, title, link, published_date, category, status, retry_count, ai_retry_count, ai_execution_note, article_content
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
        SET status = 'PENDING_AI',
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

  async claimNextAiTask(): Promise<ArticleTask | null> {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");
      const result = await client.query<ArticleRow>(`
        SELECT _id, title, link, published_date, category, status, retry_count, ai_retry_count, ai_execution_note, article_content
        FROM articles
        WHERE status = 'PENDING_AI'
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
          SET status = 'PROCESSING_AI', updated_at = NOW()
          WHERE _id = $1
          RETURNING _id, title, link, published_date, category, status, retry_count, ai_retry_count, ai_execution_note, article_content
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

  async completeAiTask(
    articleId: string,
    brief: {
      category: "Market" | "Sectors" | "Pre-IPO";
      heading: string;
      sentiment: "Positive" | "Neutral" | "Negative";
      summary: string;
      impact: string;
      detailedBrief: string;
    }
  ): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `
          INSERT INTO ai_daily_briefs (article_id, category, heading, sentiment, summary, impact, detailed_brief, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
          ON CONFLICT (article_id) DO UPDATE
          SET category = EXCLUDED.category,
              heading = EXCLUDED.heading,
              sentiment = EXCLUDED.sentiment,
              summary = EXCLUDED.summary,
              impact = EXCLUDED.impact,
              detailed_brief = EXCLUDED.detailed_brief,
              updated_at = NOW()
        `,
        [
          articleId,
          brief.category,
          brief.heading,
          brief.sentiment,
          brief.summary,
          brief.impact,
          brief.detailedBrief
        ]
      );

      await client.query(
        `
          UPDATE articles
          SET status = 'COMPLETED',
              updated_at = NOW()
          WHERE _id = $1
        `,
        [articleId]
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async skipAiTask(articleId: string, note: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'COMPLETED',
            ai_execution_note = $2,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [articleId, note]
    );
  }

  async requeueAiTask(articleId: string, error: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'PENDING_AI',
            ai_retry_count = ai_retry_count + 1,
            last_error = $2,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [articleId, error]
    );
  }

  async failAiTask(articleId: string, error: string): Promise<void> {
    await this.pool.query(
      `
        UPDATE articles
        SET status = 'FAILED_AI',
            ai_retry_count = ai_retry_count + 1,
            last_error = $2,
            updated_at = NOW()
        WHERE _id = $1
      `,
      [articleId, error]
    );
  }
}
