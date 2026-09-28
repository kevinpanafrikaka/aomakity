CREATE TABLE tenders (
  id TEXT PRIMARY KEY,
  reference TEXT UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  summary TEXT,
  buyer TEXT,
  source TEXT,
  source_url TEXT,
  country TEXT DEFAULT 'GN',
  region TEXT,
  sector TEXT,
  market_type TEXT,
  target TEXT,
  published_at TEXT,
  deadline_at TEXT,
  budget_amount REAL,
  budget_currency TEXT DEFAULT 'GNF',
  pdf_url TEXT,
  pdf_hash TEXT,
  status TEXT DEFAULT 'active',
  enriched BOOLEAN DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_tenders_deadline ON tenders(deadline_at);
CREATE INDEX idx_tenders_sector ON tenders(sector);
CREATE INDEX idx_tenders_region ON tenders(region);
CREATE INDEX idx_tenders_status ON tenders(status);
CREATE INDEX idx_tenders_published ON tenders(published_at);

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  type TEXT,
  config TEXT,
  cron TEXT,
  active BOOLEAN DEFAULT 1,
  last_success_at TEXT,
  last_error_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  parent_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE favorites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tender_id TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, tender_id)
);
CREATE INDEX idx_favorites_user ON favorites(user_id);

CREATE TABLE raw_pages (
  id TEXT PRIMARY KEY,
  source_id TEXT,
  url TEXT,
  r2_key TEXT,
  status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT (datetime('now'))
);

-- Seed : source ARMP (unique source confirmée à ce stade — voir §13 pour l'URL vérifiée)
INSERT INTO sources (id, name, url, type, active) VALUES
  ('src_armp', 'ARMP Guinée', 'https://armpguinee.org/appels-doffres/', 'html', 1);
