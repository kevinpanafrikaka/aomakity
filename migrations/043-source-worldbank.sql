-- Source Banque mondiale (01/10/2026, décision de Kevin) : avis de passation des marchés des projets financés par la Banque en Guinée
-- (appels à manifestation d'intérêt, invitations à soumissionner), via son API ouverte search.worldbank.org/api/v2/procnotices.
-- Licence CC BY 4.0 : mention de la source obligatoire (« The World Bank: World Bank Procurement Notices »), sans laisser croire à un soutien.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_worldbank', 'Banque mondiale', 'https://projects.worldbank.org/en/projects-operations/procurement', 'api', 1);
UPDATE sources SET slug = 'banque-mondiale', initials = 'BM', accent_color = '#1D4ED8', verified = 1, profile_public = 1,
  description = 'Avis de passation des marchés des projets financés par la Banque mondiale en Guinée (consultants, fournitures, travaux). Source : The World Bank, World Bank Procurement Notices (licence CC BY 4.0). AOMakity n''est ni affiliée à la Banque mondiale ni soutenue par elle.'
  WHERE id = 'src_worldbank';
