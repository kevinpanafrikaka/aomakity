-- Mot de passe oublié + rate limiting sur les routes publiques d'auth — 26/09/2026.

-- Jeton haché (contrairement à verification_token, non haché mais à usage moins critique
-- car il ne permet que de confirmer un email, pas de prendre le contrôle d'un compte) et
-- expirant (1h, imposé côté code dans forgot-password.ts/reset-password.ts).
ALTER TABLE users ADD COLUMN password_reset_token_hash TEXT;
ALTER TABLE users ADD COLUMN password_reset_expires_at TEXT;

-- Fenêtre fixe par clé (ex: "login:1.2.3.4") — voir auth/src/rate-limit.ts. Pas besoin
-- d'expiration explicite : une clé inactive depuis longtemps se réinitialise simplement
-- au prochain appel (window_start trop ancien), les vieilles lignes restent minuscules.
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start TEXT NOT NULL
);
