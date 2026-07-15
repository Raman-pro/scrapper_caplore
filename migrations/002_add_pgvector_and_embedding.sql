CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE articles 
ADD COLUMN IF NOT EXISTS title_desc_embedding vector(384);

CREATE INDEX IF NOT EXISTS idx_articles_embedding_hnsw 
ON articles USING hnsw (title_desc_embedding vector_cosine_ops);
