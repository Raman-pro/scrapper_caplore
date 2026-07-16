/* eslint-disable @typescript-eslint/no-unused-vars */
import { vi } from "vitest";
import { IngestionPipeline } from "../../src/ingestion/ingestion-pipeline.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition, Fetcher } from "../../src/types.js";

vi.mock("../../src/utils/embeddings.js", () => ({
  getEmbedding: async (_text: string) => [0.1, 0.2, 0.3]
}));

class QueueStub {
  enqueued: ArticleMetadata[] = [];
  latestDate: Date | null = null;
  mockSimilarity = 0.0;

  async enqueueMany(articles: ArticleMetadata[]): Promise<number> {
    this.enqueued.push(...articles);
    return articles.length;
  }

  async getLatestPublishedDate(_category: string, _publisher: string): Promise<Date | null> {
    return this.latestDate;
  }

  async getHighestSimilarity(
    _embedding: number[],
    _daysLimit: number
  ): Promise<{ similarity: number; title: string | null; link: string | null }> {
    return {
      similarity: this.mockSimilarity,
      title: "Mock Existing",
      link: "https://example.com/mock-existing"
    };
  }

  async exists(_id: string): Promise<boolean> {
    return false;
  }
}

const feed: FeedDefinition = {
  publisher: "livemint",
  category: "news",
  url: "https://example.com/rss"
};

const articles: ArticleMetadata[] = [
  { _id: "livemint_3", title: "Three", link: "https://example.com/3", publishedDate: new Date("2026-07-15T12:00:00Z"), category: "news" },
  { _id: "livemint_2", title: "Two", link: "https://example.com/2", publishedDate: new Date("2026-07-15T11:00:00Z"), category: "news" },
  { _id: "livemint_1", title: "One", link: "https://example.com/1", publishedDate: new Date("2026-07-15T10:00:00Z"), category: "news" }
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

  it("drops semantic duplicates whose similarity score exceeds the threshold", async () => {
    const queue = new QueueStub();
    // Simulate a high similarity score of 0.9 (exceeds threshold 0.85)
    queue.mockSimilarity = 0.9;

    const pipeline = new IngestionPipeline(
      queue as never,
      [feed],
      new Map([["livemint", adapter]]),
      fetcher,
      undefined,
      0.85
    );

    await pipeline.runOnce();

    expect(queue.enqueued).toHaveLength(0);
  });

  it("skips articles immediately if their exact ID already exists in the database", async () => {
    const queue = new QueueStub();
    queue.exists = async (id) => id === "livemint_2";

    const pipeline = new IngestionPipeline(
      queue as never,
      [feed],
      new Map([["livemint", adapter]]),
      fetcher,
      undefined,
      0.85
    );

    await pipeline.runOnce();

    // livemint_2 is skipped, livemint_3 and livemint_1 are enqueued
    expect(queue.enqueued.map((article) => article._id)).toEqual(["livemint_3", "livemint_1"]);
  });
});
