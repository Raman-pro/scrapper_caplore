import { createApp } from "../app.js";

const app = createApp();

process.once("SIGINT", () => app.aiWorker.stop());
process.once("SIGTERM", () => app.aiWorker.stop());

try {
  await app.aiWorker.start();
} finally {
  await app.pool.end();
}
