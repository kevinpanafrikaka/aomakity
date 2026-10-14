-- Secteurs de l'organisation (14/10/2026, décision de Kevin : « plusieurs secteurs », 3 au plus, le premier est le
-- principal). `sectors` = tableau JSON ordonné de libellés de la liste SECTORS ; `sector` reste le secteur principal
-- (= premier élément), lu partout ailleurs (complétude du profil Entreprise, administration).
-- À appliquer sur db-users AVANT de déployer le worker `user` : il lit cette colonne.
ALTER TABLE companies ADD COLUMN sectors TEXT;
UPDATE companies SET sectors = json_array(sector) WHERE sector IS NOT NULL AND sector <> '';
