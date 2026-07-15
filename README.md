# Event-Driven News Ingestion Pipeline

TypeScript implementation of a PostgreSQL-backed news ingestion and scraping pipeline.

## What It Does

- Fetches RSS feeds from configured financial-news sources.
- Normalizes feed entries through publisher adapters.
- Uses a category-local micro-cache to avoid database reads during delta ingestion.
- Stores article metadata and task lifecycle in PostgreSQL.
- Lets concurrent workers claim tasks safely with `FOR UPDATE SKIP LOCKED`.
- Extracts article text from JSON-LD, Next.js payloads, then conservative HTML fallback.
- Handles rate limiting with task requeueing and bounded exponential backoff.

## Quick Start

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create `.env` from `.env.example` and set `DATABASE_URL`.

3. Run migrations:

   ```sh
   npm run migrate
   ```

4. Start ingestion or workers:

   ```sh
   npm run ingest
   npm run worker
   ```

## Scripts

- `npm run migrate` applies SQL migrations.
- `npm run ingest` runs the ingestion loop every `INGESTION_INTERVAL_MINUTES`.
- `npm run worker` drains pending article tasks.
- `npm run smoke:ingest` performs one ingestion run.
- `npm run smoke:worker` drains until no pending task is available.
- `npm run typecheck`, `npm run lint`, and `npm test` verify the codebase.

## Configuration

See `.env.example` for required and optional environment variables. Feed URLs are currently hardcoded in `src/ingestion/sources.ts` so they can be adjusted in one place if publishers change their RSS endpoints.

## PM2

`ecosystem.config.cjs` defines:

- `ingestion-cron`: single producer process.
- `scraper-worker`: clustered consumer process.

Run with:

```sh
pm2 start ecosystem.config.cjs
```
