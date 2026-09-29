-- Nature du marché (Fournitures / Travaux / Services / Consultance), posée par enrichment.
-- Distincte de market_type, qui ne dit que la nature de l'avis (appel_offres / attribution).
-- À appliquer sur db-tenders.
ALTER TABLE tenders ADD COLUMN procurement_type TEXT;
CREATE INDEX idx_tenders_procurement_type ON tenders(procurement_type);
