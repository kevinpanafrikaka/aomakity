-- db-issuer (28/12/2026) : dépôt des candidatures aux AO publiés sur AOMakity (décisions de Kevin, docs/reprise.md).
-- Règle : les dossiers restent FERMÉS jusqu'à la date limite, pour tous les AO. Avant, l'émetteur ne voit que leur nombre ;
-- le worker issuer refuse la liste et les fichiers. Rien n'est chiffré : la fermeture est un contrôle d'accès du serveur.
--
-- issuer_applications : un dossier par entreprise et par AO (company_id de db-users, sans JOIN entre bases).
--   draft     : pièces en cours d'envoi, pas encore déposé (jamais montré à l'émetteur, même après la date limite)
--   submitted : déposé, toutes les pièces obligatoires présentes ; accusé de réception receipt_no + submitted_at
--   withdrawn : retiré par le candidat avant la date limite (fichiers supprimés)
CREATE TABLE IF NOT EXISTS issuer_applications (
  id TEXT PRIMARY KEY,
  tender_id TEXT NOT NULL REFERENCES issuer_tenders(id),
  user_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  company_name TEXT NOT NULL,
  company_info TEXT, -- JSON : fiche de l'entreprise au moment du dépôt (jamais RCCM ni NIF), montrée à l'émetteur après la date limite
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'withdrawn')),
  receipt_no TEXT UNIQUE,
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tender_id, company_id)
);
CREATE INDEX IF NOT EXISTS idx_issuer_applications_tender ON issuer_applications(tender_id, status);
CREATE INDEX IF NOT EXISTS idx_issuer_applications_user ON issuer_applications(user_id);

-- Une pièce par emplacement demandé (doc_index = rang dans issuer_tenders.required_docs, figé après publication).
-- Fichier dans le compartiment privé aomakity-emetteurs : candidatures/<tender_id>/<application_id>/<doc_index>-….pdf
CREATE TABLE IF NOT EXISTS issuer_application_files (
  application_id TEXT NOT NULL REFERENCES issuer_applications(id),
  doc_index INTEGER NOT NULL,
  label TEXT NOT NULL,
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (application_id, doc_index)
);

-- Heure à laquelle l'émetteur a été prévenu que les dossiers sont ouverts (cron du worker issuer). L'ouverture elle-même
-- ne dépend pas de cette colonne : elle se lit sur la date limite.
ALTER TABLE issuer_tenders ADD COLUMN opened_notified_at TEXT;
