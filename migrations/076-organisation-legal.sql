-- Formulaire entreprise (13/10/2026, décisions de Kevin) : NIF et email professionnel, et « statut » = forme
-- juridique OHADA (liste dans workers/user/src/profile-options.ts, fondée sur les formes réellement présentes
-- dans l'annuaire Telemo). RCCM = registration_number (déjà là), site web = website (déjà là).
-- Obligatoires pour tous dès que le formulaire est rempli : nom et statut. En plus, pour le forfait Entreprise :
-- RCCM, NIF, email professionnel et site web (une page Facebook ou LinkedIn est acceptée).
-- db-users.
ALTER TABLE companies ADD COLUMN nif TEXT;
ALTER TABLE companies ADD COLUMN pro_email TEXT;

-- Anciennes valeurs génériques : seules « individuelle » et « autre » existent encore telles quelles.
UPDATE companies SET org_type = 'association' WHERE org_type IN ('ong', 'cooperative');
UPDATE companies SET org_type = NULL WHERE org_type IN ('societe', 'cabinet');
