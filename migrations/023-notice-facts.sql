-- Exploitation des avis écartés (30/09/2026) : attributions -> awards, plans de passation -> planned_procurements,
-- rectificatifs -> tender_updates. Remplis par enrichment (message noticeOnly), voir workers/enrichment/src/notice.ts.
ALTER TABLE tenders ADD COLUMN notice_processed INTEGER NOT NULL DEFAULT 0;

CREATE TABLE awards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_id TEXT NOT NULL UNIQUE,      -- tenders.id de l'avis d'attribution
  tender_id TEXT,                      -- AO d'origine retrouvé (nullable)
  buyer TEXT,
  object TEXT NOT NULL,
  winner TEXT,
  amount INTEGER,
  currency TEXT,
  reference TEXT,
  awarded_at TEXT,                     -- AAAA-MM-JJ si connue
  provisional INTEGER NOT NULL DEFAULT 0,
  sector TEXT,
  region TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_awards_winner ON awards(winner);
CREATE INDEX idx_awards_buyer ON awards(buyer);

CREATE TABLE planned_procurements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_id TEXT NOT NULL,             -- tenders.id du plan
  buyer TEXT,
  object TEXT NOT NULL,
  procurement_type TEXT,
  sector TEXT,
  planned_period TEXT,                 -- texte libre : « 2e trimestre 2026 », « mars 2026 »
  estimated_amount INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_planned_notice ON planned_procurements(notice_id);

CREATE TABLE tender_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_id TEXT NOT NULL UNIQUE,
  tender_id TEXT,                      -- AO d'origine retrouvé (nullable)
  action TEXT NOT NULL,                -- report | prorogation | annulation | autre
  new_deadline TEXT,
  applied INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
