-- Traduction française des projets IATI (03/10/2026) : le texte d'origine (souvent en anglais) reste dans title / description ;
-- la version française est écrite par enrichment (translate-project.ts). translated_hash = empreinte du texte d'origine déjà traité
-- (même quand il est déjà en français et ne demande aucune traduction), pour ne rien retraduire tant que la source ne change pas.
ALTER TABLE dev_projects ADD COLUMN title_fr TEXT;
ALTER TABLE dev_projects ADD COLUMN description_fr TEXT;
ALTER TABLE dev_projects ADD COLUMN translated_hash TEXT;
