-- Faits officiels fournis par la source (ex. fiche Telemo : dates et montants), placés avant le texte du document quand l'IA le résume.
-- Le texte d'un dossier d'appel d'offres garde parfois d'anciennes dates (vu sur Telemo le 03/10/2026) : la fiche officielle prime.
ALTER TABLE tenders ADD COLUMN official_facts TEXT;
