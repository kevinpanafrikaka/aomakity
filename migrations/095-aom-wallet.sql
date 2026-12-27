-- Points AOM (27/12/2026, décisions de Kevin). Base : db-payments.
-- 1 AOM = 10 000 GNF. Un solde par compte (un compte = une entreprise), rempli par 4 packs Chariow, qui paie les forfaits
-- (Nakry 5,5 AOM, Nimba 11 AOM par mois) et la publication d'appels d'offres (25 AOM par tranche de 15 jours).
-- Les quantités sont des entiers en DIXIÈMES d'AOM (5,5 AOM = 55) : jamais de nombre à virgule dans un solde.

-- Le CHECK est la vraie protection contre un solde négatif : un débit trop grand fait échouer tout le lot (transaction D1).
CREATE TABLE aom_accounts (
  user_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Journal : chaque mouvement du solde. (reason, ref) unique = un même achat, cadeau ou débit ne passe qu'une fois.
CREATE TABLE aom_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('purchase', 'gift', 'subscription', 'renewal', 'publish', 'extend', 'refund')),
  ref TEXT NOT NULL,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (reason, ref)
);
CREATE INDEX idx_aom_ledger_user ON aom_ledger (user_id, created_at DESC);

-- Achats de packs : pending (page de paiement ouverte) → paid (Chariow confirme) → credited (AOM versés, reçu envoyé).
CREATE TABLE aom_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  pack INTEGER NOT NULL CHECK (pack IN (6, 15, 30, 100)),
  units INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'GNF',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'credited', 'failed')),
  provider_ref TEXT,
  receipt_number TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  credited_at TEXT
);
CREATE INDEX idx_aom_orders_user ON aom_orders (user_id, created_at DESC);
CREATE INDEX idx_aom_orders_status ON aom_orders (status, created_at);
CREATE UNIQUE INDEX idx_aom_orders_ref ON aom_orders (provider_ref) WHERE provider_ref IS NOT NULL;

-- 20 AOM offerts au lancement : une seule fois par organisation (compte entreprise ET domaine vérifié).
CREATE TABLE aom_gifts (
  company_id TEXT PRIMARY KEY,
  domain_key TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  units INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Réabonnement automatique depuis le solde. 0 par défaut dans la base : un forfait obtenu autrement (code promo, ancien
-- paiement) ne doit jamais débiter un solde sans accord. L'achat d'un forfait en AOM le met à 1 (activé par défaut, décision
-- de Kevin), et l'utilisateur peut le couper. renew_notice = fin de période pour laquelle le rappel a déjà été envoyé.
ALTER TABLE subscriptions ADD COLUMN auto_renew INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subscriptions ADD COLUMN period TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE subscriptions ADD COLUMN renew_notice TEXT;
