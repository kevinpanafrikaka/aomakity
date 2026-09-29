-- Badge « source vérifiée » (30/09/2026). Les 4 sources actuelles sont vérifiées par Kevin ; plus tard, les comptes de
-- sources créés par des utilisateurs devront l'être avant d'afficher le badge. À appliquer sur db-tenders.
ALTER TABLE sources ADD COLUMN verified INTEGER NOT NULL DEFAULT 0;
UPDATE sources SET verified = 1 WHERE id IN ('src_armp', 'src_224business', 'src_jaoguinee', 'src_oboulot');
