-- « Envoyer un exemple » (Mes alertes) : utilisable une seule fois par compte. Date du seul envoi, NULL = pas encore utilisé. db-users.
ALTER TABLE users ADD COLUMN example_sent_at TEXT;
