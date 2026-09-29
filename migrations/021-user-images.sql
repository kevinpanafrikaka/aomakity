-- Photo de profil et logo d'entreprise (30/09/2026). Les clés pointent vers le bucket R2 makony-media
-- (avatars/users/<id>/<aléa>.<ext>, avatars/companies/<id>/<aléa>.<ext>). NULL = pas d'image. À appliquer sur db-users.
ALTER TABLE users ADD COLUMN avatar_key TEXT;
ALTER TABLE companies ADD COLUMN logo_key TEXT;
