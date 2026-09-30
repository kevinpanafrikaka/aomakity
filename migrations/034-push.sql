-- Notifications sur l'appareil (Web Push), db-users. Un abonnement par navigateur/appareil ; l'adresse `endpoint` est unique.
CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_ok_at TEXT
);
CREATE INDEX idx_push_user ON push_subscriptions (user_id);

-- Annonces d'AOMakity : envoyées aussi sur les appareils abonnés, une seule fois (date d'envoi).
ALTER TABLE announcements ADD COLUMN pushed_at TEXT;
