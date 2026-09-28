CREATE TABLE ai_cache (
  id TEXT PRIMARY KEY,
  prompt_hash TEXT UNIQUE NOT NULL,
  response TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_ai_cache_prompt_hash ON ai_cache(prompt_hash);

CREATE TABLE ai_usage (
  id TEXT PRIMARY KEY,
  caller TEXT NOT NULL,
  model TEXT NOT NULL,
  cached BOOLEAN DEFAULT 0,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_ai_usage_caller ON ai_usage(caller);
CREATE INDEX idx_ai_usage_created ON ai_usage(created_at);

CREATE TABLE embeddings (
  id TEXT PRIMARY KEY,
  tender_id TEXT NOT NULL,
  vector TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_embeddings_tender ON embeddings(tender_id);
