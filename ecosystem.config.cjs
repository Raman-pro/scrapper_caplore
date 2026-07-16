module.exports = {
  apps: [
    {
      name: "ingestion-cron",
      script: "src/cli/ingest.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      instances: 1,
      autorestart: true,
      env: {
        NODE_ENV: "production"
      }
    },
    {
      name: "scraper-worker",
      script: "src/cli/worker.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      exec_mode: "cluster",
      instances: process.env.WORKER_CONCURRENCY || 3,
      autorestart: true,
      env: {
        NODE_ENV: "production"
      }
    },
    {
      name: "ai-worker",
      script: "src/cli/ai-worker.ts",
      interpreter: "node",
      interpreter_args: "--import tsx",
      instances: 1,
      autorestart: true,
      env: {
        NODE_ENV: "production"
      }
    }
  ]
};
