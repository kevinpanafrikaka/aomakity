-- Vérification de l'entreprise (27/12/2026, décision de Kevin) : une Page entreprise est « vérifiée » quand son compte
-- a confirmé, par un code à 6 chiffres, une adresse email sur le domaine du site web déclaré (prenom@kevin.com pour
-- kevin.com). Aucun document, aucun examen manuel : un domaine différent est refusé. Base : db-users.
-- Le changement de site web efface la vérification (organisation.ts).
ALTER TABLE companies ADD COLUMN domain_verified_at TEXT;
ALTER TABLE companies ADD COLUMN domain_verified_email TEXT;
ALTER TABLE companies ADD COLUMN verify_email TEXT;
ALTER TABLE companies ADD COLUMN verify_code_hash TEXT;
ALTER TABLE companies ADD COLUMN verify_code_expires TEXT;
ALTER TABLE companies ADD COLUMN verify_code_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN verify_codes_day TEXT;
ALTER TABLE companies ADD COLUMN verify_codes_sent INTEGER NOT NULL DEFAULT 0;
