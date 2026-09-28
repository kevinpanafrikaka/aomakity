CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sector TEXT,
  region TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  verification_token TEXT,
  whatsapp_number TEXT,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'entreprise')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_users_company ON users(company_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  refresh_token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE alert_sectors (
  user_id TEXT NOT NULL REFERENCES users(id),
  sector TEXT NOT NULL,
  PRIMARY KEY (user_id, sector)
);

CREATE TABLE alert_regions (
  user_id TEXT NOT NULL REFERENCES users(id),
  region TEXT NOT NULL,
  PRIMARY KEY (user_id, region)
);

-- Empêche les doublons d'envoi (un même tender peut repasser par notification-queue,
-- et le digest J-2 tourne une fois par jour tant que la deadline n'est pas passée).
CREATE TABLE notifications_sent (
  user_id TEXT NOT NULL REFERENCES users(id),
  tender_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  kind TEXT NOT NULL CHECK (kind IN ('new', 'reminder')),
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, tender_id, channel, kind)
);
