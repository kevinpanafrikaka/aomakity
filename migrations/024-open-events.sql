-- Clics sur « Voir l'annonce » (30/09/2026) : nouveau type d'événement 'open'. SQLite ne modifie pas un CHECK :
-- on recrée la table (les événements existants sont recopiés tels quels).
CREATE TABLE tender_events_new (
  tender_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'download', 'share', 'open')),
  visitor TEXT NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (tender_id, kind, visitor, day)
) WITHOUT ROWID;
INSERT INTO tender_events_new (tender_id, kind, visitor, day) SELECT tender_id, kind, visitor, day FROM tender_events;
DROP TABLE tender_events;
ALTER TABLE tender_events_new RENAME TO tender_events;
CREATE INDEX idx_tender_events_kind ON tender_events(tender_id, kind);
