import { createApp } from "../app.js";
import { sleep } from "../utils/time.js";

const app = createApp();
const runOnce = process.argv.includes("--once");

async function run() {
  try {
    if (runOnce) {
      const result = await app.ingestionPipeline.runOnce();
      app.logger.info(result, "Ingestion run complete");
      return;
    }

    while (true) {
      const result = await app.ingestionPipeline.runOnce();
      app.logger.info(result, "Ingestion run complete");
      await sleep(app.config.ingestionIntervalMinutes * 60_000);
    }
  } finally {
    await app.pool.end();
  }
}

await run();
