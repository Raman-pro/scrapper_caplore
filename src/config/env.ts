import "dotenv/config";

export interface AppConfig {
  databaseUrl: string;
  ingestionIntervalMinutes: number;
  workerConcurrency: number;
  scraperMinDelayMs: number;
  scraperMaxDelayMs: number;
  scraperMaxBackoffMs: number;
  logLevel: string;
  semanticThreshold: number;
  geminiApiKey?: string;
  geminiModel: string;
}

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative integer`);
  }

  return parsed;
}

export function loadConfig(): AppConfig {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const scraperMinDelayMs = readInt("SCRAPER_MIN_DELAY_MS", 2500);
  const scraperMaxDelayMs = readInt("SCRAPER_MAX_DELAY_MS", 6000);

  if (scraperMinDelayMs > scraperMaxDelayMs) {
    throw new Error("SCRAPER_MIN_DELAY_MS cannot be greater than SCRAPER_MAX_DELAY_MS");
  }

  const semanticThresholdRaw = process.env.SEMANTIC_THRESHOLD;
  const semanticThreshold = semanticThresholdRaw ? Number.parseFloat(semanticThresholdRaw) : 0.85;

  const geminiApiKey = process.env.GEMINI_API_KEY;
  const geminiModel = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";

  return {
    databaseUrl,
    ingestionIntervalMinutes: readInt("INGESTION_INTERVAL_MINUTES", 15),
    workerConcurrency: readInt("WORKER_CONCURRENCY", 1),
    scraperMinDelayMs,
    scraperMaxDelayMs,
    scraperMaxBackoffMs: readInt("SCRAPER_MAX_BACKOFF_MS", 300000),
    logLevel: process.env.LOG_LEVEL ?? "info",
    semanticThreshold,
    geminiApiKey,
    geminiModel
  };
}
