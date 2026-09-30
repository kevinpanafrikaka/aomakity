-- Source J360 (30/09/2026, décision de Kevin) : agrégateur commercial (OctopusMind), page Guinée uniquement, champs publics seulement.
-- La fiche dit clairement que J360 est un relais ; pas de badge « vérifié » (verified = 0).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_j360', 'J360', 'https://www.j360.info/appels-d-offres/afrique/guinee/', 'html', 1);
UPDATE sources SET slug = 'j360', initials = 'J3', accent_color = '#0F766E', verified = 0, profile_public = 1,
  description = 'J360 : service de veille qui rassemble des appels d''offres du monde entier. AOMakity en relaie les avis sur la Guinée (titre, date limite), avec un lien vers la fiche d''origine.'
  WHERE id = 'src_j360';
