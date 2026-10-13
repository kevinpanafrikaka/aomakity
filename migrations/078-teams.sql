-- Partage de forfait en équipe (13/10/2026, décisions de Kevin), db-users.
-- Pro = l'admin + 1 invité, Entreprise = l'admin + 3. Seul l'admin (celui qui paie) invite. Un membre rejoint l'entreprise
-- (companies) de l'admin et reçoit son forfait ; si l'admin ne se réabonne pas, tout le monde repasse en Free.
-- Un membre qui part ou est retiré repart avec une fiche entreprise vide.
--
-- users.plan reste LA valeur lue partout (jeton de connexion, alertes, API). Elle est désormais calculée :
--   plan = le meilleur entre own_plan (abonnement personnel, posé par payment via /internal/set-plan)
--          et seat_plan (forfait reçu de l'admin d'une équipe, NULL sinon).
-- Ainsi un abonnement personnel et un siège d'équipe coexistent sans s'écraser (pas de remboursement, décision de Kevin).
ALTER TABLE users ADD COLUMN own_plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE users ADD COLUMN seat_plan TEXT;
UPDATE users SET own_plan = plan;

-- Un utilisateur est membre d'au plus UNE équipe (clé primaire = le membre). L'admin n'a pas de ligne ici.
CREATE TABLE team_members (
  user_id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  joined_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_team_members_admin ON team_members (admin_id, joined_at);

-- Invitation liée à une adresse email : seul le compte qui porte cette adresse peut l'accepter. Le jeton du lien n'est
-- jamais stocké en clair (empreinte SHA-256), comme les codes de vérification.
CREATE TABLE team_invites (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  accepted_by TEXT,
  accepted_at TEXT
);
CREATE INDEX idx_team_invites_admin ON team_invites (admin_id, status);
CREATE UNIQUE INDEX idx_team_invites_pending ON team_invites (admin_id, email) WHERE status = 'pending';
