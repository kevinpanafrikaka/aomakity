-- Limite d'essais sur la vérification publique d'un code promo (13/10/2026), db-payments : avec un champ de saisie sur la
-- page des forfaits, n'importe qui peut tenter des codes ; on plafonne par adresse IP (fenêtre fixe, comme workers/auth).
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start TEXT NOT NULL
);
