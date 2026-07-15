import { loadConfig } from "../config/env.js";
import { createLogger } from "../config/logger.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";

const config = loadConfig();
const logger = createLogger(config.logLevel);
const pool = createPool(config);

try {
  const applied = await runMigrations(pool);
  logger.info({ applied }, "Migrations complete");
} finally {
  await pool.end();
}
