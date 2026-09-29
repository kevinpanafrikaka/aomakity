-- Formulaire de profil (29/09/2026, voir docs/formulaire-profil.md). À appliquer sur db-users.

ALTER TABLE users ADD COLUMN first_name TEXT;
ALTER TABLE users ADD COLUMN last_name TEXT;
ALTER TABLE users ADD COLUMN job_role TEXT;          -- dirigeant | commercial | marches_publics | consultant | autre
ALTER TABLE users ADD COLUMN usage_mode TEXT;        -- entreprise | independant | ong_cabinet | veille
ALTER TABLE users ADD COLUMN market_size TEXT;       -- petits | moyens | grands | tous
ALTER TABLE users ADD COLUMN experience TEXT;        -- aucune | quelques | regulier
ALTER TABLE users ADD COLUMN city_region TEXT;       -- une des 8 régions
ALTER TABLE users ADD COLUMN city TEXT;              -- préfecture (ou commune pour Conakry)
ALTER TABLE users ADD COLUMN free_description TEXT;  -- une phrase, facultative
ALTER TABLE users ADD COLUMN profile_completed_at TEXT;

-- Choix du profil, conservés en entier même quand le forfait n'en active qu'une partie (Pro : 3 secteurs,
-- 2 régions). alert_sectors / alert_regions restent la source des alertes réellement envoyées.
CREATE TABLE profile_sectors (
  user_id TEXT NOT NULL REFERENCES users(id),
  sector TEXT NOT NULL,
  PRIMARY KEY (user_id, sector)
);
CREATE TABLE profile_regions (
  user_id TEXT NOT NULL REFERENCES users(id),
  region TEXT NOT NULL,
  PRIMARY KEY (user_id, region)
);
CREATE TABLE user_market_types (
  user_id TEXT NOT NULL REFERENCES users(id),
  market_type TEXT NOT NULL,
  PRIMARY KEY (user_id, market_type)
);

-- Profil Organisation (forfait Entreprise) : name, sector et region existent déjà.
ALTER TABLE companies ADD COLUMN org_type TEXT;             -- societe | ong | cabinet | cooperative | individuelle | autre
ALTER TABLE companies ADD COLUMN city_region TEXT;
ALTER TABLE companies ADD COLUMN city TEXT;
ALTER TABLE companies ADD COLUMN company_size TEXT;         -- 1-5 | 6-20 | 21-50 | 51-200 | 200+
ALTER TABLE companies ADD COLUMN registration_number TEXT;
ALTER TABLE companies ADD COLUMN website TEXT;
ALTER TABLE companies ADD COLUMN billing_name TEXT;
ALTER TABLE companies ADD COLUMN profile_completed_at TEXT;
