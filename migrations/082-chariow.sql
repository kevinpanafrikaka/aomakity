-- Paiement par Chariow (09/12/2026, décision de Kevin : Chariow remplace ChapChapPay). db-payments.
-- 1) transactions.provider : qui a encaissé (les anciennes lignes sont des paiements ChapChapPay).
--    Le cron de rattrapage (chariow-reconcile.ts) ne relit chez Chariow que les lignes 'chariow'.
ALTER TABLE transactions ADD COLUMN provider TEXT NOT NULL DEFAULT 'chapchappay';
CREATE INDEX IF NOT EXISTS idx_transactions_pending_provider ON transactions(provider, status, created_at);

-- 2) Livraisons de webhooks (« Pulses ») déjà traitées. Chariow renvoie la même livraison jusqu'à 5 fois avec le
--    même x-pulse-delivery-id : on la note pour la reconnaître. La vraie protection contre une double activation
--    reste l'UPDATE ... WHERE status = 'pending' de chariow.ts (une seule requête peut le gagner).
CREATE TABLE IF NOT EXISTS chariow_deliveries (
  delivery_id TEXT PRIMARY KEY,
  event TEXT,
  sale_id TEXT,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3) subscriptions.last_transaction_id : dernier paiement appliqué à l'abonnement. Permet de rejouer une activation
--    (après une panne du worker user) sans rallonger deux fois la période (activate.ts).
ALTER TABLE subscriptions ADD COLUMN last_transaction_id TEXT;
