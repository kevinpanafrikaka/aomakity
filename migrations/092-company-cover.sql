-- Image de couverture de l'organisation (26/12/2026, choix de Kevin) : bandeau en haut de « Mon entreprise ».
-- Base : db-users. Fichier dans makony-media (avatars/companies/<id>/<hash>.ext), comme le logo.
ALTER TABLE companies ADD COLUMN cover_key TEXT;
