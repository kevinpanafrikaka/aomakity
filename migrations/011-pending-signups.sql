-- Vérification de l'email AVANT la création du compte (28/09/2026) : « Continuer » sur un email
-- nouveau envoie un code à 6 chiffres, le compte n'est créé qu'après la saisie du bon code.
-- Cette table garde l'état d'une inscription en attente, sans créer de ligne dans users.
--
-- code_hash / attempts : mêmes règles que verification_code_* et password_reset_* (code à 6
-- chiffres haché, 5 essais). ticket_hash : jeton opaque (256 bits) remis après la bonne saisie
-- du code, exigé par /register — sans lui, n'importe qui pourrait créer un compte sans preuve.
CREATE TABLE IF NOT EXISTS pending_signups (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  code_expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  ticket_hash TEXT,
  ticket_expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
