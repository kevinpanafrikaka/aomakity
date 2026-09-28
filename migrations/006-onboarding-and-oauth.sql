-- Onboarding (formulaire de préférences après inscription) + connexion Google —
-- décisions du 26/09/2026 avec Kevin.

ALTER TABLE users ADD COLUMN full_name TEXT;
ALTER TABLE users ADD COLUMN age INTEGER;
ALTER TABLE users ADD COLUMN profession TEXT;
ALTER TABLE users ADD COLUMN referral_source TEXT;

-- 'password' ou 'google'. password_hash reste NOT NULL (recréer la table pour l'assouplir
-- serait disproportionné) : les comptes Google reçoivent une valeur sentinelle non
-- vérifiable comme mot de passe plutôt qu'une vraie valeur — voir auth/src/google-auth.ts.
ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';
ALTER TABLE users ADD COLUMN google_sub TEXT;

-- Index partiel : plusieurs lignes avec google_sub NULL (comptes password) doivent coexister
-- sans violer l'unicité, seule une vraie valeur de google_sub doit être unique.
CREATE UNIQUE INDEX idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
