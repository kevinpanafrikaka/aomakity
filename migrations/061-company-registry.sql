-- Base nationale des entreprises (03/10/2026, décision de Kevin) : annuaires publics d'entreprises, d'abord la liste des fournisseurs inscrits sur Telemo
-- (1 412 candidats avec numéro d'immatriculation). Distinct de `firms` (attributaires de marchés). NON PUBLIQUE pour l'instant : aucune API ne l'expose.
-- Téléphone et adresse sont conservés pour un usage futur (contacts avec leur source) ; ils ne doivent pas s'afficher par défaut.
CREATE TABLE IF NOT EXISTS company_registry (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  reg_number TEXT NOT NULL,
  reg_key TEXT NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  city TEXT,
  address TEXT,
  phone TEXT,
  registered_year INTEGER,
  firm_id TEXT,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (source, reg_key)
);
CREATE INDEX IF NOT EXISTS idx_company_registry_name_key ON company_registry (name_key);
CREATE INDEX IF NOT EXISTS idx_company_registry_firm ON company_registry (firm_id);
