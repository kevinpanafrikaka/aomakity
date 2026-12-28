-- db-issuer (28/12/2026) : dossier d'un appel d'offres rédigé dans l'Espace émetteur.
-- image_key     : image de l'avis, au format paysage 16:9 (compartiment privé aomakity-emetteurs, ao/<id>/image-….ext)
-- required_docs : pièces demandées aux candidats, JSON [{ "label": "…", "required": true }]
-- criteria      : critères de notation, JSON [{ "label": "…", "points": 40 }], total 100 pour publier
ALTER TABLE issuer_tenders ADD COLUMN image_key TEXT;
ALTER TABLE issuer_tenders ADD COLUMN required_docs TEXT NOT NULL DEFAULT '[]';
ALTER TABLE issuer_tenders ADD COLUMN criteria TEXT NOT NULL DEFAULT '[]';
