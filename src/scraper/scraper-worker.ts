import type { AppConfig } from "../config/env.js";
import type { Logger } from "../config/logger.js";
import type { ArticleQueue } from "../queue/article-queue.js";
import type { Fetcher } from "../types.js";
import { FetchHttpClient, HttpError } from "../utils/http.js";
import { boundedExponentialBackoff, randomIntBetween, sleep } from "../utils/time.js";
import { extractArticleContent } from "./content-extractor.js";

export interface ScraperWorkerOptions {
  stopWhenIdle?: boolean;
}

export class ScraperWorker {
  private consecutiveRateLimitFailures = 0;
  private running = false;

  constructor(
    private readonly queue: ArticleQueue,
    private readonly config: Pick<
      AppConfig,
      "scraperMinDelayMs" | "scraperMaxDelayMs" | "scraperMaxBackoffMs"
    >,
    private readonly logger?: Logger,
    private readonly fetcher: Fetcher = new FetchHttpClient()
  ) {}

  async start(options: ScraperWorkerOptions = {}): Promise<void> {
    this.running = true;

    while (this.running) {
      const task = await this.queue.claimNext();
      if (!task) {
        if (options.stopWhenIdle) {
          return;
        }

        await sleep(1000);
        continue;
      }

      try {
        this.logger?.info({ id: task._id, link: task.link }, "Scraping article");
        const html = await this.fetcher.fetchText(task.link);
        const content = extractArticleContent(html);

        if (!content) {
          await this.queue.failTask(task._id, "No article content could be extracted");
          continue;
        }

        await this.queue.completeTask(task._id, content);
        this.consecutiveRateLimitFailures = 0;
        this.logger?.info({ id: task._id }, "Article completed");
      } catch (error) {
        if (error instanceof HttpError && error.status === 429) {
          await this.queue.requeueTask(task._id, error.message);
          await this.backoffAfterRateLimit();
          continue;
        }

        const message = error instanceof Error ? error.message : String(error);
        await this.queue.failTask(task._id, message);
        this.logger?.warn({ id: task._id, error: message }, "Article failed");
      }

      await this.jitter();
    }
  }

  stop(): void {
    this.running = false;
  }

  private async jitter(): Promise<void> {
    const delay = randomIntBetween(this.config.scraperMinDelayMs, this.config.scraperMaxDelayMs);
    await sleep(delay);
  }

  private async backoffAfterRateLimit(): Promise<void> {
    this.consecutiveRateLimitFailures += 1;
    const delay = boundedExponentialBackoff(
      this.config.scraperMaxDelayMs,
      this.consecutiveRateLimitFailures,
      this.config.scraperMaxBackoffMs
    );

    this.logger?.warn(
      { delay, failures: this.consecutiveRateLimitFailures },
      "Rate limited; backing off before next claim"
    );
    await sleep(delay);
  }
}
