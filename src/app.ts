import { loadConfig } from "./config/env.js";
import { createLogger } from "./config/logger.js";
import { createPool } from "./db/pool.js";
import { ArticleQueue } from "./queue/article-queue.js";
import { FEEDS } from "./ingestion/sources.js";
import { createAdapters } from "./ingestion/adapters/index.js";
import { IngestionPipeline } from "./ingestion/ingestion-pipeline.js";
import { ScraperWorker } from "./scraper/scraper-worker.js";
import { AiWorker } from "./ai/ai-worker.js";

export function createApp() {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);
  const pool = createPool(config);
  const queue = new ArticleQueue(pool);

  return {
    config,
    logger,
    pool,
    queue,
    ingestionPipeline: new IngestionPipeline(
      queue,
      FEEDS,
      createAdapters(),
      undefined,
      logger,
      config.semanticThreshold
    ),
    scraperWorker: new ScraperWorker(queue, config, logger),
    aiWorker: new AiWorker(queue, config, logger)
  };
}
