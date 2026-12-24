-- Espace émetteur, étape 1 : « Publier un AO » (décisions de Kevin du 23 et du 24/12/2026). db-issuer, base du worker `issuer`.
--
-- issuer_orgs : une organisation qui publie des AO (ONG, projet, entreprise, institution). Elle est créée par un utilisateur
-- et ne peut rien publier tant qu'un administrateur d'AOMakity ne l'a pas validée (status = 'approved') : évite les faux AO.
-- buyer_id renvoie à la fiche d'émetteur d'AOM World (db-tenders.buyers.id) quand elle existe déjà (pas de JOIN entre bases).
CREATE TABLE IF NOT EXISTS issuer_orgs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('public', 'bailleur', 'ong', 'prive')),
  buyer_id TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  website TEXT,
  city TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  review_note TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_issuer_orgs_status ON issuer_orgs(status, created_at);

-- Comptes AOMakity rattachés à une organisation émettrice. Étape 1 : une seule organisation par compte.
CREATE TABLE IF NOT EXISTS issuer_members (
  org_id TEXT NOT NULL REFERENCES issuer_orgs(id),
  user_id TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'editor')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, user_id)
);

-- AO rédigés par un émetteur. Brouillon modifiable, puis publié (copié dans db-tenders sous l'identifiant tender_id,
-- source src_aomakity), puis clôturé ou annulé. Le document (PDF) est rangé dans le compartiment R2 aomakity-emetteurs
-- (doc_key = ao/<id>/document.pdf) et recopié dans makony-pdfs à la publication, comme les avis collectés.
CREATE TABLE IF NOT EXISTS issuer_tenders (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES issuer_orgs(id),
  created_by TEXT NOT NULL,
  title TEXT NOT NULL,
  reference TEXT,
  description TEXT NOT NULL DEFAULT '',
  procurement_type TEXT,
  sector TEXT,
  region TEXT,
  deadline_at TEXT,
  submission TEXT,
  contact_email TEXT,
  doc_key TEXT,
  doc_name TEXT,
  doc_size INTEGER,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'cancelled')),
  tender_id TEXT UNIQUE,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_issuer_tenders_org ON issuer_tenders(org_id, created_at);
