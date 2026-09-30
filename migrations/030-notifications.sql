-- Notifications dans l'application (cloche). db-users.
-- notifications : une ligne par utilisateur (rapport du jour). announcements : annonces d'AOMakity, pour tous les forfaits,
-- saisies à la main ; announcement_reads mémorise qui les a lues. app_reported : AO déjà cités dans un rapport de la cloche
-- (notifications_sent n'accepte que les canaux email et whatsapp).
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('daily_report')),
  title TEXT NOT NULL,
  body TEXT,
  data TEXT, -- JSON : { tenderIds: [...] }
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
);
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at DESC);

CREATE TABLE announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT, -- chemin interne facultatif, ex. /acheteurs
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE announcement_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, announcement_id)
);

CREATE TABLE app_reported (
  user_id TEXT NOT NULL,
  tender_id TEXT NOT NULL,
  PRIMARY KEY (user_id, tender_id)
);

-- Interrupteur du rapport dans la cloche (réglable séparément de l'email, écran /alertes à venir).
ALTER TABLE users ADD COLUMN notif_report_enabled INTEGER NOT NULL DEFAULT 1;
