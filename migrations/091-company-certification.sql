-- Attestation de la personne qui inscrit l'organisation (26/12/2026, décision de Kevin) : case à cocher obligatoire
-- avant « Continuer » (« Je certifie être autorisé(e) à représenter cette organisation et que les informations
-- fournies sont exactes » ; pour un indépendant : « Je certifie que les informations fournies sont exactes »).
-- À appliquer sur db-users. Preuve en cas de litige : date et compte qui a coché.
ALTER TABLE companies ADD COLUMN certified_at TEXT;
ALTER TABLE companies ADD COLUMN certified_by TEXT;
