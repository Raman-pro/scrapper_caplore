import type { Logger } from "../config/logger.js";
import type { ArticleQueue } from "../queue/article-queue.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition, Fetcher } from "../types.js";
import { FetchHttpClient } from "../utils/http.js";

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
    private readonly logger?: Logger
  ) {}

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
      const queued = await this.queue.enqueueMany(newArticles);

      result.feedsProcessed += 1;
      result.parsedArticles += articles.length;
      result.queuedArticles += queued;

      this.logger?.info(
        { category: feed.category, parsed: articles.length, selected: newArticles.length, queued },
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
        break;
      }

      selected.push(article);
    }

    return selected;
  }
}
