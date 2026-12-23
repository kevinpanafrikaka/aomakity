-- Offre de lancement (décisions de Kevin du 09/12 et du 23/12/2026) : un mois du forfait Entreprise offert, sans code,
-- à toute organisation inscrite du 12/01/2027 au 07/02/2027. db-payments.
-- Une ligne par essai accordé. Les clés RCCM et NIF (normalisées par le worker user : majuscules, sans espaces,
-- points, tirets ni barres obliques) sont uniques : une même organisation n'a droit qu'à un essai, même avec un autre
-- compte. company_id est unique aussi (les membres d'une équipe partagent l'organisation de l'admin).
CREATE TABLE IF NOT EXISTS launch_trials (
  user_id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL UNIQUE,
  rccm_key TEXT NOT NULL UNIQUE,
  nif_key TEXT NOT NULL UNIQUE,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ends_at TEXT NOT NULL,
  -- Dernier rappel envoyé avant la fin de l'essai : 7, 3 ou 1 (jours restants). NULL = aucun.
  last_reminder INTEGER
);
CREATE INDEX IF NOT EXISTS idx_launch_trials_ends ON launch_trials(ends_at);
