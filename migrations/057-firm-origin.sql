-- Entreprises nationales vs internationales (02/10/2026, demande de Kevin) : une entreprise qui remporte un
-- marché en Guinée n'est pas forcément guinéenne (financement international = appel d'offres souvent ouvert à
-- l'international). Valeur posée à la main après vérification de chaque fiche contre sa source (PV ARMP, API
-- Banque mondiale, pages ISDB) — jamais devinée depuis le seul nom.
ALTER TABLE firms ADD COLUMN origin TEXT CHECK (origin IN ('nationale','internationale'));
