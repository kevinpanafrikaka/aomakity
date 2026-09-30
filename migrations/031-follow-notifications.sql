-- Étape 2 des notifications (db-users) : notification par AO d'une source ou d'un acheteur suivi.
-- SQLite ne modifie pas un CHECK : la table est recréée avec le nouveau type et la colonne tender_id (une notification par AO).
CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('daily_report', 'followed')),
  title TEXT NOT NULL,
  body TEXT,
  data TEXT,
  tender_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);
INSERT INTO notifications_new (id, user_id, kind, title, body, data, created_at, read_at)
  SELECT id, user_id, kind, title, body, data, created_at, read_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_new RENAME TO notifications;
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE UNIQUE INDEX idx_notifications_followed ON notifications (user_id, tender_id) WHERE kind = 'followed';

-- Interrupteur de la cloche pour les sources et acheteurs suivis (l'email reste réglé par digest_enabled / instant_enabled).
ALTER TABLE users ADD COLUMN notif_follows_enabled INTEGER NOT NULL DEFAULT 1;
