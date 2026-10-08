-- Compteurs d'interaction pour les cartes AOM Radar (08/10/2026, demande de Kevin : carte d'un marché prévu comme
-- une carte AO, « tout y compris les compteurs »). Même mécanique que project_events/project_favorites (migration
-- 068), clée sur planned_procurements.id (entier) plutôt que dev_projects.aid : pas de « download », un marché
-- prévu n'a pas de PDF.
CREATE TABLE planned_events (
  planned_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'share', 'open')),
  visitor TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (planned_id, kind, visitor, day)
) WITHOUT ROWID;
CREATE INDEX idx_planned_events_kind ON planned_events(planned_id, kind);

CREATE TABLE planned_favorites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  planned_id INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, planned_id)
);
CREATE INDEX idx_planned_favorites_user ON planned_favorites(user_id);
