-- « Un compte = une entreprise » (26/12/2026, décision de Kevin) : chaque compte décrit d'abord son organisation.
-- À appliquer sur db-users.
--   nature        : entreprise | independant | ong | public | groupement (la forme OHADA, org_type, ne concerne
--                   que « entreprise ») ; NULL = organisation pas encore décrite (le compte est invité à le faire
--                   une fois, à sa prochaine connexion).
--   founded_year  : année de création (servira à « Mon entreprise » et aux conditions d'expérience des AO).
--   social_links  : réseaux sociaux, tableau JSON d'adresses (facultatif, pour la future page publique).
ALTER TABLE companies ADD COLUMN nature TEXT;
ALTER TABLE companies ADD COLUMN founded_year INTEGER;
ALTER TABLE companies ADD COLUMN social_links TEXT;

-- Organisations déjà décrites avec une forme juridique : on en déduit la nature.
UPDATE companies SET nature = 'ong' WHERE nature IS NULL AND org_type = 'association';
UPDATE companies SET nature = 'entreprise' WHERE nature IS NULL AND org_type IS NOT NULL;
