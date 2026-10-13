-- Notifications d'équipe (13/10/2026), db-users : invitation reçue, membre arrivé ou parti, retrait, forfait d'équipe perdu
-- ou retrouvé. SQLite ne sait pas modifier un CHECK : la table est recréée avec le nouveau type « team », données et index conservés.
CREATE TABLE notifications_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('daily_report', 'followed', 'fav_reminder', 'team')),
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
