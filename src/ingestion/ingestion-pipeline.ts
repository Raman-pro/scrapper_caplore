import type { Logger } from "../config/logger.js";
import type { ArticleQueue } from "../queue/article-queue.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition, Fetcher } from "../types.js";
import { FetchHttpClient } from "../utils/http.js";
import { getEmbedding } from "../utils/embeddings.js";

export interface IngestionRunResult {
  feedsProcessed: number;
  parsedArticles: number;
  queuedArticles: number;
}

export class IngestionPipeline {
  constructor(
    private readonly queue: ArticleQueue,
    private readonly feeds: FeedDefinition[],
    private readonly adapters: Map<FeedDefinition["publisher"], FeedAdapter>,
    private readonly fetcher: Fetcher = new FetchHttpClient(),
    private readonly logger?: Logger,
    private readonly semanticThreshold = 0.85
  ) { }

  async runOnce(): Promise<IngestionRunResult> {
    const result: IngestionRunResult = {
      feedsProcessed: 0,
      parsedArticles: 0,
      queuedArticles: 0
    };

    for (const feed of this.feeds) {
      const adapter = this.adapters.get(feed.publisher);
      if (!adapter) {
        throw new Error(`No feed adapter registered for ${feed.publisher}`);
      }

      this.logger?.info({ feed }, "Fetching feed");
      const xml = await this.fetcher.fetchText(feed.url);
      const articles = adapter.parseFeed(xml, feed);

      const newArticles = await this.selectNewArticles(articles, feed.publisher);

      // Semantic Deduplication
      const uniqueArticles: ArticleMetadata[] = [];
      for (const article of newArticles) {
        const alreadyExists = await this.queue.exists(article._id);
        if (alreadyExists) {
          continue;
        }

        try {
          const embedding = await getEmbedding(article.title);
          const matchResult = await this.queue.getHighestSimilarity(embedding, 2);

          if (matchResult.similarity > this.semanticThreshold) {
            this.logger?.info(
              {
                incoming: { title: article.title, link: article.link },
                existing: { title: matchResult.title, link: matchResult.link },
                similarity: matchResult.similarity
              },
              "Semantic duplicate detected. Skipping article."
            );
            continue;
          }

          article.embedding = embedding;
          uniqueArticles.push(article);
        } catch (error) {
          this.logger?.warn(
            { title: article.title, error: error instanceof Error ? error.message : String(error) },
            "Failed semantic check, enqueuing anyway"
          );
          uniqueArticles.push(article);
        }
      }

      const queued = await this.queue.enqueueMany(uniqueArticles);

      result.feedsProcessed += 1;
      result.parsedArticles += articles.length;
      result.queuedArticles += queued;

      this.logger?.info(
        { publisher: feed.publisher, parsed: articles.length, selected: uniqueArticles.length, queued },
        "Feed processed"
      );
    }

    return result;
  }

  private async selectNewArticles(articles: ArticleMetadata[], publisher: string): Promise<ArticleMetadata[]> {
    const selected: ArticleMetadata[] = [];
    const categoryCutoffs = new Map<string, Date | null>();
    const finishedCategories = new Set<string>();

    for (const article of articles) {
      const category = article.category;
      if (finishedCategories.has(category)) {
        continue;
      }

      if (!categoryCutoffs.has(category)) {
        const latestDate = await this.queue.getLatestPublishedDate(category, publisher);
        categoryCutoffs.set(category, latestDate);
      }

      const cutoffDate = categoryCutoffs.get(category);
      if (cutoffDate && article.publishedDate && article.publishedDate.getTime() <= cutoffDate.getTime()) {
        finishedCategories.add(category);
        continue;
      }

      selected.push(article);
    }

    return selected;
  }
}
