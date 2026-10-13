-- Codes promo réutilisables (13/10/2026, décision de Kevin : phase de test jusqu'à fin novembre, prix réels
-- inchangés). Un même code peut désormais servir à plusieurs comptes (max_uses), avec une date de fin fixe
-- facultative (ends_at, ISO) qui sert à la fois de fin d'accès et de dernière date d'utilisation du code.
-- Une ligne par compte et par code dans promo_redemptions (clé primaire = pas deux fois le même compte).
-- redeemed_by / redeemed_at ne sont plus écrits : l'historique est dans promo_redemptions.
-- db-payments.
ALTER TABLE promo_codes ADD COLUMN max_uses INTEGER NOT NULL DEFAULT 1;
ALTER TABLE promo_codes ADD COLUMN uses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE promo_codes ADD COLUMN ends_at TEXT;
UPDATE promo_codes SET uses = 1 WHERE redeemed_by IS NOT NULL;

CREATE TABLE promo_redemptions (
  code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  redeemed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (code, user_id)
);
INSERT INTO promo_redemptions (code, user_id, redeemed_at)
  SELECT code, redeemed_by, redeemed_at FROM promo_codes WHERE redeemed_by IS NOT NULL;
