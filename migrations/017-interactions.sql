-- Interactions « réseau social » (29/09/2026, voir docs/reseau-social.md). À appliquer sur db-tenders.
-- Un événement = un visiteur, une action, un AO, un jour : la clé primaire dédoublonne (une vue par personne et par
-- jour). `visitor` = « u:<id utilisateur> » ou « a:<identifiant anonyme du navigateur> ». Jamais exposé : seuls les
-- totaux sortent de l'API. Les « enregistrés » viennent de la table favorites (déjà là).
CREATE TABLE tender_events (
  tender_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'download', 'share')),
  visitor TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (tender_id, kind, visitor, day)
) WITHOUT ROWID;
CREATE INDEX idx_tender_events_kind ON tender_events(tender_id, kind);
CREATE INDEX idx_favorites_tender ON favorites(tender_id);

-- Suivre une source (comme suivre une page).
CREATE TABLE source_follows (
  user_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, source_id)
) WITHOUT ROWID;
CREATE INDEX idx_source_follows_source ON source_follows(source_id);
