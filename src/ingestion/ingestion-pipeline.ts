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

      const latestPublishedDate = await this.queue.getLatestPublishedDate(feed.category);
      const newArticles = this.selectNewArticles(articles, latestPublishedDate);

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
        { category: feed.category, parsed: articles.length, selected: uniqueArticles.length, queued },
        "Feed processed"
      );
    }

    return result;
  }

  private selectNewArticles(articles: ArticleMetadata[], latestPublishedDate: Date | null): ArticleMetadata[] {
    if (!latestPublishedDate) {
      return articles;
    }

    const selected: ArticleMetadata[] = [];
    for (const article of articles) {
      if (article.publishedDate && article.publishedDate.getTime() <= latestPublishedDate.getTime()) {
        console.log("aah baby I got breaked by date test")
        break;
      }

      selected.push(article);
    }

    return selected;
  }
}
