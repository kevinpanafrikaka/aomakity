-- Attributions multi-lots (06/10/2026, demande de Kevin) : un avis DGCMP groupe parfois plusieurs lettres de
-- notification, chacune à une entreprise différente pour un lot différent du même marché (ex. src_dgcmp_14860,
-- onze lots, onze gagnants). La contrainte UNIQUE(notice_id) interdisait plusieurs lignes par avis — remplacée
-- par UNIQUE(notice_id, lot_label). lot_label est NOT NULL DEFAULT '' (pas NULL) pour que les avis à un seul
-- gagnant (tous les autres, aucun changement de comportement) gardent l'unicité réelle d'une ligne par avis :
-- deux NULL ne sont jamais égaux dans un index UNIQUE SQLite, deux '' le sont.
CREATE TABLE awards_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notice_id TEXT NOT NULL,
  lot_label TEXT NOT NULL DEFAULT '',
  tender_id TEXT,
  buyer TEXT,
  object TEXT NOT NULL,
  winner TEXT,
  amount INTEGER,
  currency TEXT,
  reference TEXT,
  awarded_at TEXT,
  provisional INTEGER NOT NULL DEFAULT 0,
  sector TEXT,
  region TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  firm_id TEXT,
  duplicate_of TEXT,
  UNIQUE(notice_id, lot_label)
);
INSERT INTO awards_new (id, notice_id, lot_label, tender_id, buyer, object, winner, amount, currency, reference, awarded_at, provisional, sector, region, created_at, firm_id, duplicate_of)
  SELECT id, notice_id, '', tender_id, buyer, object, winner, amount, currency, reference, awarded_at, provisional, sector, region, created_at, firm_id, duplicate_of FROM awards;
DROP TABLE awards;
ALTER TABLE awards_new RENAME TO awards;
CREATE INDEX idx_awards_winner ON awards(winner);
CREATE INDEX idx_awards_buyer ON awards(buyer);
CREATE INDEX idx_awards_firm ON awards(firm_id);
