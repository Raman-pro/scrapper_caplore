import { IngestionPipeline } from "../../src/ingestion/ingestion-pipeline.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition, Fetcher } from "../../src/types.js";

class QueueStub {
  enqueued: ArticleMetadata[] = [];
  latestDate: Date | null = null;

  async enqueueMany(articles: ArticleMetadata[]): Promise<number> {
    this.enqueued.push(...articles);
    return articles.length;
  }

  async getLatestPublishedDate(category: string): Promise<Date | null> {
    return this.latestDate;
  }
}

const feed: FeedDefinition = {
  publisher: "livemint",
  category: "livemint:news",
  url: "https://example.com/rss"
};

const articles: ArticleMetadata[] = [
  { _id: "livemint_3", title: "Three", link: "https://example.com/3", publishedDate: new Date("2026-07-15T12:00:00Z"), category: feed.category },
  { _id: "livemint_2", title: "Two", link: "https://example.com/2", publishedDate: new Date("2026-07-15T11:00:00Z"), category: feed.category },
  { _id: "livemint_1", title: "One", link: "https://example.com/1", publishedDate: new Date("2026-07-15T10:00:00Z"), category: feed.category }
];

const adapter: FeedAdapter = {
  publisher: "livemint",
  parseFeed: () => articles
};

const fetcher: Fetcher = {
  fetchText: async () => "<rss />"
};

describe("IngestionPipeline", () => {
  it("queues all items during bootstrap mode", async () => {
    const queue = new QueueStub();
    const pipeline = new IngestionPipeline(
      queue as never,
      [feed],
      new Map([["livemint", adapter]]),
      fetcher
    );

    await pipeline.runOnce();

    expect(queue.enqueued.map((article) => article._id)).toEqual([
      "livemint_3",
      "livemint_2",
      "livemint_1"
    ]);
  });

  it("stops checking when an article's date is older than or equal to the latest processed date", async () => {
    const queue = new QueueStub();
    queue.latestDate = new Date("2026-07-15T11:00:00Z");

    const pipeline = new IngestionPipeline(
      queue as never,
      [feed],
      new Map([["livemint", adapter]]),
      fetcher
    );

    await pipeline.runOnce();

    expect(queue.enqueued.map((article) => article._id)).toEqual(["livemint_3"]);
  });
});
