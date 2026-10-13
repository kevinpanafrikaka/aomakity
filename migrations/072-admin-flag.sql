-- Version admin (10/10/2026, décision de Kevin : « on a pas encore construit la version admin »). Remplace le
-- secret partagé unique (ADMIN_SECRET, voir workers/api-gateway/src/admin-guard.ts) par un vrai indicateur sur le
-- compte : plus robuste (lié à une session qui expire, pas un secret à coller/retenir) et ouvre la porte à inviter
-- quelqu'un d'autre plus tard sans tout refaire. db-users.
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;

UPDATE users SET is_admin = 1 WHERE email = 'kevinkandet05@gmail.com';
