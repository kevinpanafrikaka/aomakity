-- Source Le Travail 224 (01/10/2026, décision de Kevin) : site guinéen d'emploi et d'appels d'offres (WordPress), catégorie « Appels d'offre ».
-- Relais : il republie des avis d'autres organismes (AGEROUTE, projet KOUNKI, etc.). Pas de coche « vérifiée » (verified = 0).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_letravail224', 'Le Travail 224', 'https://letravail224.com/category/appels-doffre/', 'api', 1);
UPDATE sources SET slug = 'letravail224', initials = 'L2', accent_color = '#B45309', verified = 0, profile_public = 1,
  description = 'Le Travail 224 : site guinéen d''offres d''emploi et d''appels d''offres. AOMakity en relaie les avis, avec un lien vers la page d''origine.'
  WHERE id = 'src_letravail224';
