-- Achat de crédits émetteur par Chariow (25/12/2026). db-payments.
-- Une commande = un pack (1, 5 ou 10 crédits ; 1, 2 ou 4 depuis la migration 088), au prix normal ou au prix de lancement (−50 % du 12/01 au 07/02/2027).
-- Le prix réel est celui de la vente Chariow (recopié à la confirmation). À la confirmation, le worker payment demande
-- au worker issuer de créditer l'organisation (idempotent : issuer_credit_ledger.order_id unique), puis envoie le reçu.
CREATE TABLE IF NOT EXISTS credit_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  org_id TEXT NOT NULL,
  pack INTEGER NOT NULL CHECK (pack IN (1, 5, 10)),
  launch INTEGER NOT NULL DEFAULT 0,
  credits INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'GNF',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'credited', 'failed')),
  provider TEXT NOT NULL DEFAULT 'chariow',
  provider_ref TEXT,
  receipt_number TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  credited_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_credit_orders_pending ON credit_orders(status, created_at);
CREATE INDEX IF NOT EXISTS idx_credit_orders_ref ON credit_orders(provider_ref);
CREATE INDEX IF NOT EXISTS idx_credit_orders_org ON credit_orders(org_id, created_at);

-- Numérotation continue des reçus, par année : AOM-2027-00001…
CREATE TABLE IF NOT EXISTS receipt_counters (
  year INTEGER PRIMARY KEY,
  last INTEGER NOT NULL DEFAULT 0
);
