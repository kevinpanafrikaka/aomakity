-- Date de résiliation d'un abonnement (l'accès reste actif jusqu'à current_period_end). À appliquer sur db-payments.
ALTER TABLE subscriptions ADD COLUMN cancelled_at TEXT;
