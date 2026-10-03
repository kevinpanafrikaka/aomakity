-- Signalements d'erreur sur une entreprise (03/10/2026) : fiche d'attributaire (firms.id) ou inscrite de l'annuaire
-- Telemo (company_registry.id). Lus par Kevin ; rien ne change automatiquement.
CREATE TABLE company_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL,
  message TEXT NOT NULL,
  user_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_company_reports_company ON company_reports(company_id);
