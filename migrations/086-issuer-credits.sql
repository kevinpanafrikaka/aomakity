-- Crédits de l'Espace émetteur (décisions de Kevin du 25/12/2026). db-issuer.
-- 1 crédit = 15 jours de publication (15/30/45/60 j = 1/2/3/4 crédits). Un seul compte par organisation, un seul solde.
-- Validité : une seule date d'expiration par organisation = dernier achat + 1 an (chaque achat prolonge tout le solde).
ALTER TABLE issuer_orgs ADD COLUMN credits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE issuer_orgs ADD COLUMN credits_expire_at TEXT;          -- « AAAA-MM-JJ HH:MM:SS » (UTC), NULL = jamais acheté
ALTER TABLE issuer_orgs ADD COLUMN credits_reminded TEXT;           -- dernier rappel envoyé pour l'expiration en cours : '30' ou '7'
-- Coordonnées de facturation (facture au nom de l'organisation).
ALTER TABLE issuer_orgs ADD COLUMN address TEXT;
ALTER TABLE issuer_orgs ADD COLUMN nif TEXT;

-- Crédits déjà payés pour un AO publié (base du calcul d'un report : nouvelle durée − crédits payés).
ALTER TABLE issuer_tenders ADD COLUMN credits_paid INTEGER NOT NULL DEFAULT 0;

-- Journal de tous les mouvements de crédits (achat, publication, report, expiration, remboursement technique, geste admin).
-- order_id = commande du worker payment : unique, pour qu'un même paiement ne crédite jamais deux fois.
CREATE TABLE IF NOT EXISTS issuer_credit_ledger (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES issuer_orgs(id),
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('purchase', 'publish', 'extend', 'expire', 'refund', 'admin')),
  order_id TEXT,
  tender_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_ledger_order ON issuer_credit_ledger(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_credit_ledger_org ON issuer_credit_ledger(org_id, created_at);
