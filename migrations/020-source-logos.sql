-- Logo des sources (30/09/2026). Chemin relatif au site (frontend/public/sources/) pour les 4 sources actuelles ;
-- pour un futur compte de source, ce sera une URL de média envoyé. NULL = pastille à initiales. À appliquer sur db-tenders.
ALTER TABLE sources ADD COLUMN logo_url TEXT;
UPDATE sources SET logo_url = '/sources/armp.png' WHERE id = 'src_armp';
UPDATE sources SET logo_url = '/sources/jaoguinee.webp' WHERE id = 'src_jaoguinee';
UPDATE sources SET logo_url = '/sources/224business.png' WHERE id = 'src_224business';
UPDATE sources SET logo_url = '/sources/oboulot.png' WHERE id = 'src_oboulot';
