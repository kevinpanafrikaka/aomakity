-- Quatre types d'émetteurs (02/10/2026, décision de Kevin) : public, bailleur (finance), ong (exécute sur le terrain, associations et
-- fédérations comprises), privé. L'ancien type « international » est éclaté. SQLite ne sait pas modifier un CHECK : la table est reconstruite.
CREATE TABLE buyers_new (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('public','bailleur','ong','prive')),
  description TEXT,
  website TEXT,
  accent_color TEXT,
  initials TEXT,
  logo_url TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  managed_by TEXT NOT NULL DEFAULT 'makony',
  profile_public INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO buyers_new (id, slug, name, kind, description, website, accent_color, initials, logo_url, verified, managed_by, profile_public, created_at)
  SELECT id, slug, name,
    CASE
      WHEN kind = 'international' AND slug IN ('fem-gef-fonds-pour-l-environnement-mondial','pnud','fao','oms','pam','unicef','enabel','expertise-france','giz','wardip') THEN 'bailleur'
      WHEN kind = 'international' AND slug IN ('afric-conseil-sarl','africap-rh') THEN 'prive'
      WHEN kind = 'international' THEN 'ong'
      ELSE kind
    END,
    description, website, accent_color, initials, logo_url, verified, managed_by, profile_public, created_at
  FROM buyers;
DROP TABLE buyers;
ALTER TABLE buyers_new RENAME TO buyers;
