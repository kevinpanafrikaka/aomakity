-- Compteurs d'interaction pour les projets AOM Projets (08/10/2026, demande de Kevin : carte de projet comme une
-- carte AO). Mêmes mécaniques que tender_events/favorites (migrations 017, 024, 002), mais clées sur dev_projects.aid
-- plutôt que tenders.id : pas de 'download' (un projet n'a pas de PDF).
CREATE TABLE project_events (
  project_aid TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'share', 'open')),
  visitor TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (project_aid, kind, visitor, day)
) WITHOUT ROWID;
CREATE INDEX idx_project_events_kind ON project_events(project_aid, kind);

CREATE TABLE project_favorites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_aid TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(user_id, project_aid)
);
CREATE INDEX idx_project_favorites_user ON project_favorites(user_id);
