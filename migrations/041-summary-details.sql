-- Résumé détaillé à deux niveaux (01/10/2026) : JSON {v, accroche, nature_avis, details{objet, eligibilite, criteres, garantie, depot, duree, documents, contact...}}
-- produit par enrichment (message detailsOnly) à partir de tenders.source_text. Le champ summary existant reste (emails, repli).
ALTER TABLE tenders ADD COLUMN summary_details TEXT;
