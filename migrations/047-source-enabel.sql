-- Source Enabel (01/10/2026, décision de Kevin) : agence belge de développement, marchés publics en Guinée (enabel.be/fr/marches-publics/).
-- Source officielle : date de clôture, statut, référence et cahier des charges en PDF. Enabel est aussi l'acheteur de ces marchés.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_enabel', 'Enabel', 'https://www.enabel.be/fr/marches-publics/', 'api', 1);
UPDATE sources SET slug = 'enabel', initials = 'EN', accent_color = '#1D6FA3', verified = 1, profile_public = 1,
  logo_url = '/sources/enabel.webp',
  description = 'Enabel, agence belge de développement : ses marchés publics en Guinée (services, fournitures, travaux), relayés par AOMakity avec un lien vers l''annonce d''origine et le cahier des charges.'
  WHERE id = 'src_enabel';
