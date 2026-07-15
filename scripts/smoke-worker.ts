import { createApp } from "../src/app.js";

const app = createApp();

try {
  await app.scraperWorker.start({ stopWhenIdle: true });
  app.logger.info("Smoke worker completed");
} finally {
  await app.pool.end();
}
