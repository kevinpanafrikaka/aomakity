-- Durée de l'abonnement acheté (mensuel 30 jours / annuel 365 jours). À appliquer sur db-payments.
ALTER TABLE transactions ADD COLUMN period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('monthly', 'annual'));
