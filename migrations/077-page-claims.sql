-- Vérification d'une Page entreprise (13/10/2026, décisions de Kevin), db-tenders.
-- Deux voies, un seul badge vert :
--   telemo   : l'entreprise est dans l'annuaire Telemo (company_registry). La personne tape l'email enregistré là-bas
--              (3 essais, puis blocage 24 h) ; un code à 6 chiffres (10 min, 5 essais) part à cet email réel.
--   document : entreprise absente de Telemo (ou fiche sans email) : la personne envoie son document RCCM, revu à la
--              main dans l'admin. Le document n'est JAMAIS affiché publiquement.
-- Au succès, la fiche publique passe à managed_by = 'owner', claimed_by = <compte>, verified = 1 : c'est une « Page ».
CREATE TABLE page_claims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('telemo', 'document')),
  status TEXT NOT NULL CHECK (status IN ('code_sent', 'pending_review', 'verified', 'rejected', 'replaced')),
  target_registry_id TEXT,        -- company_registry.id (voie telemo)
  target_firm_id TEXT,            -- firms.id d'une fiche existante (voie document), sinon une nouvelle fiche sera créée
  company_name TEXT NOT NULL,
  declared TEXT,                  -- JSON : nom, RCCM, NIF, statut, site, ville tels que déclarés (voie document)
  code_hash TEXT,
  code_expires_at TEXT,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  document_key TEXT,              -- clé R2 (claims/<id>/…), jamais exposée publiquement
  document_type TEXT,
  note TEXT,                      -- motif du refus, montré à la personne
  firm_id TEXT,                   -- fiche obtenue au succès
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at TEXT
);
CREATE INDEX idx_page_claims_user ON page_claims (user_id, created_at);
CREATE INDEX idx_page_claims_status ON page_claims (status, created_at);

-- Essais ratés sur « l'email enregistré chez Telemo » : 3 par personne et par entreprise, puis blocage 24 h.
CREATE TABLE page_claim_guesses (
  user_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, target_id)
);
