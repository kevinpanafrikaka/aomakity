-- Projets de développement en Guinée (02/10/2026, décision de Kevin) : projets de l'ONU et des grands bailleurs, publiés en données ouvertes
-- par leurs organismes selon le standard IATI (International Aid Transparency Initiative) et lus via l'API ouverte de d-portal.org.
-- Ce ne sont PAS des appels d'offres : ils alimentent la rubrique « Projets » d'AOM World, pas le fil des AO.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_iati', 'IATI – Projets de développement', 'https://d-portal.org/ctrack.html?country_code=GN', 'api', 1);
-- Pas de fiche publique : cette source ne publie pas d'appels d'offres.
UPDATE sources SET slug = 'iati', initials = 'IA', accent_color = '#1E6091', verified = 1, profile_public = 0 WHERE id = 'src_iati';

CREATE TABLE IF NOT EXISTS dev_projects (
  aid TEXT PRIMARY KEY,                -- identifiant IATI de l'activité
  publisher_ref TEXT NOT NULL,         -- identifiant IATI de l'organisme (ex. XM-DAC-41114)
  publisher TEXT NOT NULL,             -- nom lisible (PNUD, UNICEF...)
  title TEXT NOT NULL,
  description TEXT,
  status TEXT,                         -- planned | implementation | completed | other
  start_at TEXT,
  end_at TEXT,
  budget_eur REAL,                     -- engagement converti en euros par d-portal (indicatif)
  sector TEXT,
  url TEXT NOT NULL,                   -- fiche sur d-portal
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_dev_projects_publisher ON dev_projects(publisher_ref);
CREATE INDEX IF NOT EXISTS idx_dev_projects_end ON dev_projects(end_at);
