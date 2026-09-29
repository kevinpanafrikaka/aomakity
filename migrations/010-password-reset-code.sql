-- Réinitialisation du mot de passe par code à 6 chiffres (28/09/2026), à la place d'un lien :
-- même raison que la vérification email (migration 009), un lien peut être consommé d'avance par
-- le scanner de sécurité d'un client mail.
--
-- Les colonnes password_reset_token_hash / password_reset_expires_at (migration 007) sont
-- réutilisées : token_hash contient désormais le hash SHA-256 du code, pas d'un jeton de lien.
-- Seul un compteur d'essais est ajouté, comme verification_code_attempts : un code à 6 chiffres
-- n'a qu'un million de combinaisons et doit être protégé contre la force brute.
ALTER TABLE users ADD COLUMN password_reset_attempts INTEGER NOT NULL DEFAULT 0;
