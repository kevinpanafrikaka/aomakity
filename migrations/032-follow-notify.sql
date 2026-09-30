-- Interrupteur par suivi (db-tenders) : 1 = prévenir dans la cloche quand cette source / cet acheteur publie.
ALTER TABLE source_follows ADD COLUMN notify INTEGER NOT NULL DEFAULT 1;
ALTER TABLE buyer_follows ADD COLUMN notify INTEGER NOT NULL DEFAULT 1;
