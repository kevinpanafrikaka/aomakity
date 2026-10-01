-- Source Guinée Jobs (01/10/2026, décision de Kevin) : portail d'emploi WordPress neuf ; sa rubrique « Appels d'offres » est vide pour l'instant,
-- la source est branchée d'avance pour récupérer les avis dès leur publication. Pas de coche « vérifiée » (verified = 0).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_guineejobs', 'Guinée Jobs', 'https://guineejobs.com/appels-doffres/', 'api', 1);
UPDATE sources SET slug = 'guineejobs', initials = 'GJ', accent_color = '#0F766E', verified = 0, profile_public = 1,
  logo_url = '/sources/guineejobs.webp',
  description = 'Guinée Jobs : portail guinéen d''offres d''emploi, qui ouvre une rubrique d''appels d''offres. AOMakity en relaie les avis, avec un lien vers la page d''origine.'
  WHERE id = 'src_guineejobs';
