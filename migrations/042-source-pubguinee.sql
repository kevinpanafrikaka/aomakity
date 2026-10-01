-- Source Pub-Guinée (01/10/2026, décision de Kevin) : site guinéen de publication d'annonces (WordPress), catégorie « Appels d'offre ».
-- Relais : surtout les avis du projet PIDACC-BN/GN ; ~2 à 3 avis par mois. Pas de coche « vérifiée » (verified = 0).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_pubguinee', 'Pub-Guinée', 'https://pubguinee.com/category/appels-doffre/', 'api', 1);
UPDATE sources SET slug = 'pubguinee', initials = 'PG', accent_color = '#0E7490', verified = 0, profile_public = 1,
  description = 'Pub-Guinée : site guinéen de publication d''annonces et d''avis. AOMakity en relaie les appels d''offres, avec un lien vers la page d''origine.'
  WHERE id = 'src_pubguinee';
