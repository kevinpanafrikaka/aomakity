-- Préférences d'email (30/09/2026) : le lien « Me désabonner » des rapports et alertes coupe l'un ou l'autre sans avoir à se connecter.
-- À appliquer sur db-users. 1 = actif (valeur par défaut, comportement d'avant), 0 = coupé.
ALTER TABLE users ADD COLUMN digest_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN instant_enabled INTEGER NOT NULL DEFAULT 1;
