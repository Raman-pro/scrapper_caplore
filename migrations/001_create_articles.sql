CREATE TABLE IF NOT EXISTS articles (
  _id VARCHAR PRIMARY KEY,
  title TEXT NOT NULL,
  link TEXT NOT NULL,
  published_date TIMESTAMPTZ,
  category VARCHAR NOT NULL,
  status VARCHAR NOT NULL DEFAULT 'PENDING',
  article_content TEXT,
  scraped_at TIMESTAMPTZ,
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT articles_status_check CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_articles_category_published_date
  ON articles (category, published_date DESC);

CREATE INDEX IF NOT EXISTS idx_active_tasks
  ON articles (_id)
  WHERE status IN ('PENDING', 'PROCESSING');

CREATE INDEX IF NOT EXISTS idx_pending_articles_created_at
  ON articles (created_at)
  WHERE status = 'PENDING';
