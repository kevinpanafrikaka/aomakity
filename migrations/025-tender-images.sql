-- Images des annonces (30/09/2026, décision de Kevin) : les pages d'annonce en galerie d'images (224 Business) sont
-- désormais conservées dans le bucket makony-pdfs (images/{source}/{id}/{n}.jpg) au lieu d'être jetées après l'OCR.
-- image_keys = tableau JSON des clés R2 dans l'ordre des pages ; source_text = texte lu par OCR (conservé pour pouvoir
-- refaire les résumés sans relire les images).
ALTER TABLE tenders ADD COLUMN image_keys TEXT;
ALTER TABLE tenders ADD COLUMN source_text TEXT;
