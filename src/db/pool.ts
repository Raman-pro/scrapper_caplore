import pg from "pg";
import type { AppConfig } from "../config/env.js";

export function createPool(config: Pick<AppConfig, "databaseUrl">): pg.Pool {
  return new pg.Pool({
    connectionString: config.databaseUrl,
    max: 10
  });
}

export type DbPool = pg.Pool;
export type DbClient = pg.PoolClient;
