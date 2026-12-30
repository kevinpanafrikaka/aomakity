-- db-tenders. Comptes de l'essai complet (30/12/2026, demande de Kevin) : seuls ces comptes peuvent publier un AO de test
-- (tenders.status = 'test') et le voir dans le fil. Vider la table met fin à l'essai.
CREATE TABLE IF NOT EXISTS test_users (
  user_id TEXT PRIMARY KEY,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
