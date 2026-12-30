-- db-tenders (30/12/2026) : ce que la carte du fil montre en plus pour un appel d'offres publié sur AOMakity.
-- issuer_card : JSON { org, logoKey, imageKey, requiredDocs: [{ label, required }], criteria: { priority, items } },
-- écrit par le worker issuer à la publication, NULL pour tous les avis collectés.
ALTER TABLE tenders ADD COLUMN issuer_card TEXT;
