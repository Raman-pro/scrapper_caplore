import { ScraperWorker } from "../../src/scraper/scraper-worker.js";
import { HttpError } from "../../src/utils/http.js";
import type { ArticleTask, Fetcher } from "../../src/types.js";

const task: ArticleTask = {
  _id: "livemint_1",
  title: "Article",
  link: "https://example.com/article",
  publishedDate: null,
  category: "livemint:news",
  status: "PROCESSING",
  retryCount: 0,
  aiRetryCount: 0
};

class QueueStub {
  completed: string[] = [];
  failed: string[] = [];
  requeued: string[] = [];
  private claimed = false;

  async claimNext(): Promise<ArticleTask | null> {
    if (this.claimed) {
      return null;
    }

    this.claimed = true;
    return task;
  }

  async completeTask(id: string): Promise<void> {
    this.completed.push(id);
  }

  async failTask(id: string): Promise<void> {
    this.failed.push(id);
  }

  async requeueTask(id: string): Promise<void> {
    this.requeued.push(id);
  }
}

const config = {
  scraperMinDelayMs: 0,
  scraperMaxDelayMs: 0,
  scraperMaxBackoffMs: 0
};

describe("ScraperWorker", () => {
  it("marks a task complete when content is extracted", async () => {
    const queue = new QueueStub();
    const fetcher: Fetcher = {
      fetchText: async () => `
        <script type="application/ld+json">
          {"@type":"NewsArticle","articleBody":"This article body has enough text to be accepted by the scraper worker and committed to the database queue."}
        </script>
      `
    };

    await new ScraperWorker(queue as never, config, undefined, fetcher).start({ stopWhenIdle: true });

    expect(queue.completed).toEqual(["livemint_1"]);
  });

  it("requeues and backs off on HTTP 429", async () => {
    const queue = new QueueStub();
    const fetcher: Fetcher = {
      fetchText: async () => {
        throw new HttpError("rate limited", 429, task.link);
      }
    };

    await new ScraperWorker(queue as never, config, undefined, fetcher).start({ stopWhenIdle: true });

    expect(queue.requeued).toEqual(["livemint_1"]);
  });

  it("fails a task when content cannot be extracted", async () => {
    const queue = new QueueStub();
    const fetcher: Fetcher = {
      fetchText: async () => "<html><p>Too short.</p></html>"
    };

    await new ScraperWorker(queue as never, config, undefined, fetcher).start({ stopWhenIdle: true });

    expect(queue.failed).toEqual(["livemint_1"]);
  });
});
