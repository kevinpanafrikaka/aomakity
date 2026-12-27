-- Offre de lancement (décision de Kevin du 27/12/2026) : le mois Nimba offert s'obtient avec la même vérification
-- que pour répondre aux AO (site web + adresse email du même domaine, confirmée par code), au lieu du RCCM et du NIF.
-- Une seule fois par organisation : company_id et domaine vérifié uniques. RCCM et NIF deviennent facultatifs.
-- db-payments. La table était vide le 27/12/2026 (l'offre ouvre le 12/01/2027) : on la recrée.
DROP TABLE IF EXISTS launch_trials;
CREATE TABLE launch_trials (
  user_id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL UNIQUE,
  domain_key TEXT NOT NULL UNIQUE,
  rccm_key TEXT,
  nif_key TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ends_at TEXT NOT NULL,
  -- Dernier rappel envoyé avant la fin de l'essai : 7, 3 ou 1 (jours restants). NULL = aucun.
  last_reminder INTEGER
);
CREATE INDEX IF NOT EXISTS idx_launch_trials_ends ON launch_trials(ends_at);
