CREATE TABLE worker_events (
  id TEXT PRIMARY KEY,
  worker_name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'error' CHECK (level IN ('log', 'error')),
  message TEXT NOT NULL,
  outcome TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_worker_events_worker ON worker_events(worker_name);
CREATE INDEX idx_worker_events_created ON worker_events(created_at);

CREATE TABLE worker_health (
  worker_name TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('up', 'down')),
  latency_ms INTEGER,
  checked_at TEXT NOT NULL DEFAULT (datetime('now'))
);
