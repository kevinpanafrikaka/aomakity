-- Sources OMVS et EBID (02/10/2026, décision de Kevin) : deux organisations régionales dont la Guinée est membre.
-- OMVS : Organisation pour la Mise en Valeur du fleuve Sénégal (omvs.org, API WordPress). EBID : banque de la CEDEAO (bidc-ebid.org/en/procurement/).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_omvs', 'OMVS', 'https://www.omvs.org/appel-d-offres/', 'api', 1),
  ('src_ebid', 'EBID (Banque de la CEDEAO)', 'https://www.bidc-ebid.org/en/procurement/', 'html', 1);
UPDATE sources SET slug = 'omvs', initials = 'OM', accent_color = '#0E7490', verified = 1, profile_public = 1,
  description = 'L''Organisation pour la Mise en Valeur du fleuve Sénégal (OMVS), dont la Guinée est un des quatre États membres : appels d''offres, manifestations d''intérêt et sollicitations de ses projets (eau potable rurale, navigation, énergie, semences). Relayés par AOMakity avec un lien vers l''avis d''origine.'
  WHERE id = 'src_omvs';
UPDATE sources SET slug = 'ebid', initials = 'EB', accent_color = '#7C3AED', verified = 1, profile_public = 1,
  description = 'La Banque d''investissement et de développement de la CEDEAO (EBID, Lomé) : ses marchés de consultants, de services et de fournitures, ouverts aux entreprises des États membres dont la Guinée. Relayés par AOMakity avec un lien vers le document d''origine.'
  WHERE id = 'src_ebid';
