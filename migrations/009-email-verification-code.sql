-- Remplace le lien de vérification email par un code à 6 chiffres — décision du 28/09/2026
-- avec Kevin : un lien peut être "pré-cliqué" silencieusement par les scanners de sécurité
-- de certains clients mail (Outlook Safe Links, antivirus), ce qui consommait le token avant
-- même que l'utilisateur ouvre l'email. Un code tapé à la main évite ce problème, et corrige
-- au passage un oubli de la version précédente : verification_token n'avait pas d'expiration.
--
-- Haché (comme password_reset_token_hash) et limité en tentatives — contrairement à un
-- jeton de lien (256 bits, impossible à deviner), un code à 6 chiffres n'a que 1 million de
-- combinaisons et doit être protégé contre la force brute.

ALTER TABLE users ADD COLUMN verification_code_hash TEXT;
ALTER TABLE users ADD COLUMN verification_code_expires_at TEXT;
ALTER TABLE users ADD COLUMN verification_code_attempts INTEGER NOT NULL DEFAULT 0;

ALTER TABLE users DROP COLUMN verification_token;
