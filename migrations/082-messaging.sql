-- Messagerie d'équipe (19/10/2026, décisions de Kevin), db-users.
-- Périmètre : une équipe seulement (l'admin + ses membres, voir 078-teams.sql). Deux sortes de conversations :
--   'team'   : le salon de l'équipe (tous les membres, admin compris), un seul par équipe ;
--   'direct' : messages privés entre deux membres de la même équipe (l'admin ne les lit pas).
-- Qui peut lire une conversation n'est PAS stocké : c'est calculé à chaque requête depuis team_members (le serveur
-- vérifie que la personne est dans l'équipe `admin_id` de la conversation, et pour un privé qu'elle en est un des deux
-- bouts). Quelqu'un qui quitte ou est retiré de l'équipe perd donc l'accès tout seul ; ses anciens messages restent
-- visibles des autres sous « Ancien membre ».
-- Les dates sont des chaînes ISO 8601 écrites par le worker (comparables entre elles, contrairement à datetime('now')).
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('team', 'direct')),
  admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_a TEXT REFERENCES users(id) ON DELETE CASCADE, -- privé seulement : les deux bouts, triés (user_a < user_b)
  user_b TEXT REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_message_at TEXT
);
CREATE UNIQUE INDEX idx_conversations_team ON conversations (admin_id) WHERE kind = 'team';
CREATE UNIQUE INDEX idx_conversations_direct ON conversations (admin_id, user_a, user_b) WHERE kind = 'direct';

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT,                -- NULL si le message est supprimé, ou s'il ne porte qu'un appel d'offres
  tender_id TEXT,           -- appel d'offres joint (db-tenders : pas de jointure entre bases, l'identifiant seul)
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, created_at);
CREATE INDEX idx_messages_sender ON messages (sender_id, created_at);

-- Dernier message lu par chaque personne dans chaque conversation : sert au compteur de « non lus ».
CREATE TABLE conversation_reads (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TEXT NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
);
