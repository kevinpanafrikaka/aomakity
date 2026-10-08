-- Transactions datées des projets IATI (08/10/2026, demande de Kevin, suite à la découverte que le Datastore
-- officiel IATI expose les transactions individuelles — engagements ET décaissements, chacun avec sa date — alors
-- que d-portal (notre source actuelle) ne donne qu'un instantané (commitment_eur/spend_eur). Sert à construire une
-- vraie courbe d'évolution sur la carte d'un projet, au lieu de la simple barre « Budget / Dépensé » actuelle.
-- Une ligne par transaction (une activité IATI en a en général entre 1 et une dizaine). project_aid référence
-- dev_projects.aid en texte libre (pas de clé étrangère ici, comme pour les autres tables du module : une
-- transaction peut arriver avant ou après la mise à jour du projet lui-même selon l'ordre des appels).
CREATE TABLE project_transactions (
  id TEXT PRIMARY KEY, -- aid + type + date + valeur, pour écraser proprement un doublon au passage suivant
  project_aid TEXT NOT NULL,
  type_code TEXT NOT NULL, -- code IATI : '2' engagement (commitment), '3' décaissement (disbursement)
  date TEXT NOT NULL, -- date de la transaction (pas forcément la date de valeur)
  value REAL NOT NULL,
  currency TEXT, -- devise telle que publiée (pas convertie en euros, contrairement à commitment_eur/spend_eur)
  description TEXT, -- transaction_description_narrative, quand le bailleur en donne une (ex. "Total Disbursement in November Month of 2014")
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_project_transactions_project ON project_transactions(project_aid, date);
