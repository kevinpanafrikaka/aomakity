-- Lien promotionnel, option B (12/10/2026, demande de Kevin : offrir le forfait Entreprise 2 mois à un
-- consultant). Code à usage unique : redeemed_by passe de NULL à l'utilisateur dès le premier emploi, ce qui
-- empêche toute réutilisation (vérifié atomiquement par l'UPDATE ... WHERE redeemed_by IS NULL côté serveur).
-- db-payments — même base que transactions/subscriptions, pour rester avec la logique d'activation existante.
CREATE TABLE promo_codes (
  code TEXT PRIMARY KEY,
  plan TEXT NOT NULL CHECK (plan IN ('pro', 'entreprise')),
  duration_days INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  redeemed_by TEXT,
  redeemed_at TEXT
);
