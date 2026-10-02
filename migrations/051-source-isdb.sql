-- Source BID / IsDB (02/10/2026, décision de Kevin) : marchés des projets financés par la Banque islamique de développement en Guinée
-- (isdb.org/project-procurement, filtre pays = Guinée) : appels ouverts, avis de manifestation d'intérêt et notifications d'attribution.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_isdb', 'BID (Banque islamique de développement)', 'https://www.isdb.org/project-procurement/tenders?loc=GN', 'html', 1);
UPDATE sources SET slug = 'bid', initials = 'BID', accent_color = '#00704A', verified = 1, profile_public = 1,
  description = 'La Banque islamique de développement (BID) : les marchés des projets qu''elle finance en Guinée (routes, santé, éducation, électricité) — appels d''offres, manifestations d''intérêt et notifications d''attribution. Relayés par AOMakity avec un lien vers l''avis d''origine.'
  WHERE id = 'src_isdb';
