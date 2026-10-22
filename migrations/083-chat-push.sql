-- Notifications sur l'appareil des nouveaux messages (19/10/2026, db-users).
-- Une seule alerte par conversation et par personne tant que celle-ci n'a pas rouvert la conversation : on retient la
-- date du dernier envoi ; un nouvel envoi n'est permis que si la personne a lu la conversation depuis
-- (conversation_reads.last_read_at >= last_pushed_at).
CREATE TABLE chat_push_state (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_pushed_at TEXT NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
);
