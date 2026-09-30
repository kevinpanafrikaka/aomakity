-- Rappel d'échéance des favoris dans la cloche (db-users) : nouveau type de notification, une par utilisateur et par AO.
-- SQLite ne modifie pas un CHECK : la table est recréée (les lignes existantes sont copiées).
CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('daily_report', 'followed', 'fav_reminder')),
  title TEXT NOT NULL,
  body TEXT,
  data TEXT,
  tender_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);
INSERT INTO notifications_new (id, user_id, kind, title, body, data, tender_id, created_at, read_at)
  SELECT id, user_id, kind, title, body, data, tender_id, created_at, read_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_new RENAME TO notifications;
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE UNIQUE INDEX idx_notifications_followed ON notifications (user_id, tender_id) WHERE kind = 'followed';
CREATE UNIQUE INDEX idx_notifications_reminder ON notifications (user_id, tender_id) WHERE kind = 'fav_reminder';

-- Interrupteur du rappel (écran /alertes).
ALTER TABLE users ADD COLUMN notif_reminders_enabled INTEGER NOT NULL DEFAULT 1;
