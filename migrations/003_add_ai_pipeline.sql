-- Upgrades articles table status CHECK constraint to support new states: PENDING_AI, PROCESSING_AI, FAILED_AI
ALTER TABLE articles DROP CONSTRAINT IF EXISTS articles_status_check;
ALTER TABLE articles ADD CONSTRAINT articles_status_check CHECK (
  status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'PENDING_AI', 'PROCESSING_AI', 'FAILED_AI')
);

ALTER TABLE articles ADD COLUMN IF NOT EXISTS ai_retry_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE articles ADD COLUMN IF NOT EXISTS ai_execution_note TEXT;

-- Creates serving table for AI Daily Briefs
CREATE TABLE IF NOT EXISTS ai_daily_briefs (
  article_id VARCHAR PRIMARY KEY REFERENCES articles(_id) ON DELETE CASCADE,
  category VARCHAR NOT NULL CHECK (category IN ('Market', 'Sectors', 'Pre-IPO')),
  heading VARCHAR(255) NOT NULL,
  sentiment VARCHAR NOT NULL CHECK (sentiment IN ('Positive', 'Neutral', 'Negative')),
  summary VARCHAR(500) NOT NULL,
  impact VARCHAR(500) NOT NULL,
  detailed_brief TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index strategy: composite index matching frontend query pattern (category, created_at DESC)
CREATE INDEX IF NOT EXISTS idx_ai_daily_briefs_category_created_at
  ON ai_daily_briefs (category, created_at DESC);

-- Partial index for active AI queue tasks
CREATE INDEX IF NOT EXISTS idx_active_ai_tasks
  ON articles (_id)
  WHERE status IN ('PENDING_AI', 'PROCESSING_AI');

-- Partial index to sort pending AI articles by creation timestamp
CREATE INDEX IF NOT EXISTS idx_pending_ai_articles_created_at
  ON articles (created_at)
  WHERE status = 'PENDING_AI';
