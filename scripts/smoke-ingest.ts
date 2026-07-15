import { createApp } from "../src/app.js";

const app = createApp();

try {
  const result = await app.ingestionPipeline.runOnce();
  app.logger.info(result, "Smoke ingestion completed");
} finally {
  await app.pool.end();
}
