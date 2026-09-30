-- Signalements d'erreur sur une fiche acheteur (30/09/2026) : un visiteur peut dire qu'un contact ou une information est faux.
-- Lus par Kevin ; rien ne change automatiquement sur la fiche.
CREATE TABLE buyer_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  buyer_id TEXT NOT NULL,
  message TEXT NOT NULL,
  user_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_buyer_reports_buyer ON buyer_reports(buyer_id);
