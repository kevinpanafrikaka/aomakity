-- Rapport quotidien Pro (heure choisie par l'utilisateur) — décision du 27/09/2026 avec
-- Kevin : Pro reçoit un email groupé une fois par jour à l'heure de son choix, Entreprise
-- garde les alertes instantanées déjà existantes (aucun changement pour Entreprise).

-- Guinée = UTC+0 toute l'année (pas d'heure d'été) : digest_hour est directement une heure
-- UTC, aucune conversion de fuseau nécessaire côté worker. Défaut à 8h pour que les
-- nouveaux Pro reçoivent quelque chose de sensé sans configuration immédiate.
ALTER TABLE users ADD COLUMN digest_hour INTEGER NOT NULL DEFAULT 8;

-- SQLite ne permet pas de modifier un CHECK existant : reconstruction de la table pour
-- ajouter le type 'digest' (rapport groupé Pro) à côté de 'new' et 'reminder'.
CREATE TABLE notifications_sent_new (
  user_id TEXT NOT NULL REFERENCES users(id),
  tender_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  kind TEXT NOT NULL CHECK (kind IN ('new', 'reminder', 'digest')),
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, tender_id, channel, kind)
);
INSERT INTO notifications_sent_new SELECT * FROM notifications_sent;
DROP TABLE notifications_sent;
ALTER TABLE notifications_sent_new RENAME TO notifications_sent;
