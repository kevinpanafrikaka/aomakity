-- Presse guinéenne en ligne (02/10/2026, décision de Kevin) : quatre journaux WordPress dont la rubrique d'annonces publie des avis d'appel d'offres,
-- de manifestation d'intérêt et des procès-verbaux d'ouverture des plis (CBG, Fondation Orange Guinée, SONAP, GUICOPRES/Kakandé Immo, AGRASC...).
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_visionguinee', 'Vision Guinée', 'https://www.visionguinee.info/', 'api', 1),
  ('src_guinee7', 'Guinée7', 'https://www.guinee7.com/', 'api', 1),
  ('src_guinee360', 'Guinée360', 'https://www.guinee360.com/', 'api', 1),
  ('src_lerevelateur224', 'Le Révélateur 224', 'https://www.lerevelateur224.com/', 'api', 1);
UPDATE sources SET slug = 'vision-guinee', initials = 'VG', accent_color = '#B91C1C', verified = 0, profile_public = 1,
  description = 'Vision Guinée, journal en ligne guinéen : les avis d''appel d''offres, de manifestation d''intérêt et les procès-verbaux d''ouverture des plis publiés dans sa rubrique Annonces, relayés par AOMakity avec un lien vers l''article d''origine.' WHERE id = 'src_visionguinee';
UPDATE sources SET slug = 'guinee7', initials = 'G7', accent_color = '#15803D', verified = 0, profile_public = 1,
  description = 'Guinée7, journal en ligne guinéen : les avis d''appel d''offres et de manifestation d''intérêt (entreprises, fondations, organismes publics) publiés dans sa rubrique Annonces, relayés par AOMakity avec un lien vers l''article d''origine.' WHERE id = 'src_guinee7';
UPDATE sources SET slug = 'guinee360', initials = 'G360', accent_color = '#1D4ED8', verified = 0, profile_public = 1,
  description = 'Guinée360, journal en ligne guinéen : les avis d''appel d''offres et procès-verbaux d''ouverture des plis publiés dans sa rubrique Annonce, relayés par AOMakity avec un lien vers l''article d''origine.' WHERE id = 'src_guinee360';
UPDATE sources SET slug = 'le-revelateur-224', initials = 'LR', accent_color = '#9333EA', verified = 0, profile_public = 1,
  description = 'Le Révélateur 224, journal en ligne guinéen : les avis d''appel d''offres et de manifestation d''intérêt publiés dans sa rubrique Appel d''offres, relayés par AOMakity avec un lien vers l''article d''origine.' WHERE id = 'src_lerevelateur224';
