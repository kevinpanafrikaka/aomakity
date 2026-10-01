-- Fiches entreprises (attributaires des marchés), db-tenders. Créées en brouillon à partir des avis d'attribution,
-- puis validées par Kevin ; une entreprise pourra plus tard reprendre sa fiche (managed_by -> 'owner', claimed_by).
CREATE TABLE firms (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'inconnu' CHECK (kind IN ('entreprise','association','public','groupement','personne','inconnu')),
  description TEXT,
  website TEXT,
  logo_url TEXT,
  initials TEXT,
  accent_color TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  managed_by TEXT NOT NULL DEFAULT 'makony',
  claimed_by TEXT,                          -- users.id du compte qui a repris la fiche (db-users, sans jointure)
  profile_public INTEGER NOT NULL DEFAULT 0, -- jamais à 1 pour kind = 'personne'
  needs_review INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE firm_aliases (alias TEXT PRIMARY KEY, firm_id TEXT NOT NULL);
CREATE INDEX idx_firm_aliases_firm ON firm_aliases(firm_id);
ALTER TABLE awards ADD COLUMN firm_id TEXT;
CREATE INDEX idx_awards_firm ON awards(firm_id);
