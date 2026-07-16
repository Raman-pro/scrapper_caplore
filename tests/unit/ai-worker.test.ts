/* eslint-disable @typescript-eslint/no-explicit-any */
import { AiWorker } from "../../src/ai/ai-worker.js";
import type { ArticleTask } from "../../src/types.js";

const baseTask: ArticleTask = {
  _id: "test_article_1",
  title: "AI Ingestion Breakthrough",
  link: "https://example.com/article",
  publishedDate: new Date(),
  category: "Market",
  status: "PROCESSING_AI",
  retryCount: 0,
  aiRetryCount: 0,
  articleContent: "This article contains significant market signal regarding AI processors and public tech market movements."
};

class QueueStub {
  completed: Array<{ id: string; brief: any }> = [];
  skipped: Array<{ id: string; note: string }> = [];
  requeued: Array<{ id: string; error: string }> = [];
  failed: Array<{ id: string; error: string }> = [];
  
  constructor(public currentTask: ArticleTask | null = { ...baseTask }) {}

  async claimNextAiTask(): Promise<ArticleTask | null> {
    const task = this.currentTask;
    this.currentTask = null; // Return null on next poll to simulate idle
    return task;
  }

  async completeAiTask(id: string, brief: any): Promise<void> {
    this.completed.push({ id, brief });
  }

  async skipAiTask(id: string, note: string): Promise<void> {
    this.skipped.push({ id, note });
  }

  async requeueAiTask(id: string, error: string): Promise<void> {
    this.requeued.push({ id, error });
  }

  async failAiTask(id: string, error: string): Promise<void> {
    this.failed.push({ id, error });
  }
}

const config = {
  geminiApiKey: "test-api-key",
  geminiModel: "gemini-2.5-flash"
};

describe("AiWorker", () => {
  let originalFetch: typeof fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("successfully synthesizes a daily brief when LLM outputs signal", async () => {
    const queue = new QueueStub();

    // Mock fetch to simulate successful Gemini API response
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    is_investment_signal: true,
                    category: "Market",
                    heading: "AI Breakthrough Signals Sector Rally",
                    sentiment: "Positive",
                    summary: "Scraper tech advances at rapid pace.",
                    impact: "Investors should shift focus towards real-time data tech companies.",
                    detailed_brief: "A detailed description of the AI scraper sector's current boom."
                  })
                }
              ]
            }
          }
        ]
      })
    } as any);

    const worker = new AiWorker(queue as any, config, undefined);
    await worker.start({ stopWhenIdle: true });

    expect(queue.completed.length).toBe(1);
    expect(queue.completed[0]).toEqual({
      id: "test_article_1",
      brief: {
        category: "Market",
        heading: "AI Breakthrough Signals Sector Rally",
        sentiment: "Positive",
        summary: "Scraper tech advances at rapid pace.",
        impact: "Investors should shift focus towards real-time data tech companies.",
        detailedBrief: "A detailed description of the AI scraper sector's current boom."
      }
    });
  });

  it("skips and completes task without brief if is_investment_signal is false", async () => {
    const queue = new QueueStub();

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    is_investment_signal: false,
                    category: "Market",
                    heading: "",
                    sentiment: "Neutral",
                    summary: "",
                    impact: "",
                    detailed_brief: ""
                  })
                }
              ]
            }
          }
        ]
      })
    } as any);

    const worker = new AiWorker(queue as any, config, undefined);
    await worker.start({ stopWhenIdle: true });

    expect(queue.completed.length).toBe(0);
    expect(queue.skipped.length).toBe(1);
    expect(queue.skipped[0].id).toBe("test_article_1");
    expect(queue.skipped[0].note).toContain("No material investment signal found");
  });

  it("requeues tasks with backoff on first three failures", async () => {
    const queue = new QueueStub({
      ...baseTask,
      aiRetryCount: 1 // Attempt #2 (strike 2)
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => "Rate limit exceeded"
    } as any);

    const worker = new AiWorker(queue as any, config, undefined);
    await worker.start({ stopWhenIdle: true });

    expect(queue.completed.length).toBe(0);
    expect(queue.requeued.length).toBe(1);
    expect(queue.requeued[0]).toEqual({
      id: "test_article_1",
      error: "Gemini API HTTP 429: Rate limit exceeded"
    });
    expect(queue.failed.length).toBe(0);
  });

  it("marks task as FAILED_AI on the 4th failure", async () => {
    const queue = new QueueStub({
      ...baseTask,
      aiRetryCount: 3 // Attempt #4 (strike 4)
    });

    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "Internal server error"
    } as any);

    const worker = new AiWorker(queue as any, config, undefined);
    await worker.start({ stopWhenIdle: true });

    expect(queue.completed.length).toBe(0);
    expect(queue.requeued.length).toBe(0);
    expect(queue.failed.length).toBe(1);
    expect(queue.failed[0]).toEqual({
      id: "test_article_1",
      error: "Gemini API HTTP 500: Internal server error"
    });
  });

  it("truncates UI visibility fields to respect database constraint budgets", async () => {
    const queue = new QueueStub();

    const longHeading = "A".repeat(300);
    const longSummary = "B".repeat(600);
    const longImpact = "C".repeat(600);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    is_investment_signal: true,
                    category: "Sectors",
                    heading: longHeading,
                    sentiment: "Neutral",
                    summary: longSummary,
                    impact: longImpact,
                    detailed_brief: "Adequate detailed brief content"
                  })
                }
              ]
            }
          }
        ]
      })
    } as any);

    const worker = new AiWorker(queue as any, config, undefined);
    await worker.start({ stopWhenIdle: true });

    expect(queue.completed.length).toBe(1);
    const savedBrief = queue.completed[0].brief;
    expect(savedBrief.category).toBe("Sectors");
    expect(savedBrief.heading.length).toBe(255);
    expect(savedBrief.summary.length).toBe(500);
    expect(savedBrief.impact.length).toBe(500);
    expect(savedBrief.detailedBrief).toBe("Adequate detailed brief content");
  });
});
