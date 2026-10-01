-- Doublons entre sources (01/10/2026, décision de Kevin, option B « le premier arrivé gagne ») : l'AO arrivé après est masqué (status = 'duplicate',
-- réversible : remettre 'active') et garde un renvoi vers la carte conservée.
ALTER TABLE tenders ADD COLUMN duplicate_of TEXT;
CREATE INDEX idx_tenders_duplicate_of ON tenders(duplicate_of);
