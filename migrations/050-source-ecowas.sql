-- Source CEDEAO / ECOWAS (02/10/2026, décision de Kevin) : marchés de la Commission de la CEDEAO (ecowas.int/procurement), ouverts aux entreprises
-- des États membres dont la Guinée. Volume faible, souvent hors de Guinée (Abuja, Gambie...) : à lire avec le lieu de l'avis.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_ecowas', 'CEDEAO', 'https://www.ecowas.int/procurement/', 'html', 1);
UPDATE sources SET slug = 'cedeao', initials = 'CE', accent_color = '#0B6E4F', verified = 1, profile_public = 1,
  description = 'La Commission de la CEDEAO (Communauté économique des États de l''Afrique de l''Ouest) : ses marchés de fournitures, de travaux et de services intellectuels, ouverts aux entreprises des États membres dont la Guinée. Relayés par AOMakity avec un lien vers l''avis d''origine ; beaucoup de marchés sont à Abuja ou dans un autre pays membre.'
  WHERE id = 'src_ecowas';
