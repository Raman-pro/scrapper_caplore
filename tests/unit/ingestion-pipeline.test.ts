import { IngestionPipeline } from "../../src/ingestion/ingestion-pipeline.js";
import { MicroCache } from "../../src/ingestion/micro-cache.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition, Fetcher } from "../../src/types.js";

class QueueStub {
  enqueued: ArticleMetadata[] = [];

  async enqueueMany(articles: ArticleMetadata[]): Promise<number> {
    this.enqueued.push(...articles);
    return articles.length;
  }
}

const feed: FeedDefinition = {
  publisher: "livemint",
  category: "livemint:news",
  url: "https://example.com/rss"
};

const articles: ArticleMetadata[] = [
  { _id: "livemint_3", title: "Three", link: "https://example.com/3", publishedDate: null, category: feed.category },
  { _id: "livemint_2", title: "Two", link: "https://example.com/2", publishedDate: null, category: feed.category },
  { _id: "livemint_1", title: "One", link: "https://example.com/1", publishedDate: null, category: feed.category }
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
      new MicroCache(),
      fetcher
    );

    await pipeline.runOnce();

    expect(queue.enqueued.map((article) => article._id)).toEqual([
      "livemint_3",
      "livemint_2",
      "livemint_1"
    ]);
  });

  it("short-circuits when an id is already cached", async () => {
    const queue = new QueueStub();
    const cache = new MicroCache();
    cache.update(feed.category, ["livemint_2"]);

    const pipeline = new IngestionPipeline(
      queue as never,
      [feed],
      new Map([["livemint", adapter]]),
      cache,
      fetcher
    );

    await pipeline.runOnce();

    expect(queue.enqueued.map((article) => article._id)).toEqual(["livemint_3"]);
  });
});
