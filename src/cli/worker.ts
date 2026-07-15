import { createApp } from "../app.js";

const app = createApp();

process.once("SIGINT", () => app.scraperWorker.stop());
process.once("SIGTERM", () => app.scraperWorker.stop());

try {
  await app.scraperWorker.start();
} finally {
  await app.pool.end();
}
