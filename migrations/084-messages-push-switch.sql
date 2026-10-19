-- Interrupteur « Messages d'équipe » (db-users, 19/10/2026) : coupe les notifications de l'appareil des nouveaux messages
-- sans toucher aux autres notifications. Activé par défaut, tous forfaits (la messagerie est ouverte à tous).
ALTER TABLE users ADD COLUMN notif_messages_enabled INTEGER NOT NULL DEFAULT 1;
