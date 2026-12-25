-- Packs de crédits 1, 2 et 4 (25/12/2026, décision de Kevin) : Chariow refuse tout prix au-dessus de 999 999 GNF,
-- donc les packs 5 et 10 sont abandonnés. SQLite ne modifie pas un CHECK : la table est recréée (vide au 25/12/2026).
-- db-payments.
DROP INDEX IF EXISTS idx_credit_orders_pending;
DROP INDEX IF EXISTS idx_credit_orders_ref;
DROP INDEX IF EXISTS idx_credit_orders_org;
CREATE TABLE credit_orders_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  org_id TEXT NOT NULL,
  pack INTEGER NOT NULL CHECK (pack IN (1, 2, 4)),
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
INSERT INTO credit_orders_new SELECT * FROM credit_orders WHERE pack IN (1, 2, 4);
DROP TABLE credit_orders;
ALTER TABLE credit_orders_new RENAME TO credit_orders;
CREATE INDEX idx_credit_orders_pending ON credit_orders(status, created_at);
CREATE INDEX idx_credit_orders_ref ON credit_orders(provider_ref);
CREATE INDEX idx_credit_orders_org ON credit_orders(org_id, created_at);

