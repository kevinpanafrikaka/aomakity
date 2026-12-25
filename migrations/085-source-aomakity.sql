-- Source « AOMakity » (24/12/2026) : les AO publiés directement par leur émetteur dans l'Espace émetteur (worker issuer).
-- db-tenders. Aucun module collecteur (collector l'ignore) ; fiche publique et vérifiée.
INSERT OR IGNORE INTO sources (id, name, url, type, active, slug, description, accent_color, initials, managed_by, profile_public, verified)
VALUES (
  'src_aomakity', 'AOMakity', 'https://app.aomakity.com', 'internal', 1, 'aomakity',
  'Appels d''offres publiés directement sur AOMakity par les organisations qui les lancent (ONG, projets, entreprises, institutions). Chaque émetteur est vérifié par AOMakity avant sa première publication.',
  '#7CB342', 'AO', 'makony', 1, 1
);
