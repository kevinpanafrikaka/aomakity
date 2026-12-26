-- Vérification d'une organisation émettrice (26/12/2026, décision de Kevin) : un code à 6 chiffres envoyé à une adresse
-- professionnelle (jamais gmail, yahoo, outlook…), seule voie. Si le domaine de l'adresse est celui du site officiel
-- déclaré, l'organisation est validée tout de suite ; sinon l'adresse est confirmée et l'organisation passe en examen
-- manuel (24 h ouvrées). La voie « documents » a été retirée le même jour (service plus rapide).
-- Base : db-issuer. Aucune donnée existante n'est modifiée.
ALTER TABLE issuer_orgs ADD COLUMN verify_method TEXT CHECK (verify_method IS NULL OR verify_method IN ('email'));
ALTER TABLE issuer_orgs ADD COLUMN verify_submitted_at TEXT; -- demande envoyée (NULL = pas encore demandée)
ALTER TABLE issuer_orgs ADD COLUMN verified_at TEXT;
ALTER TABLE issuer_orgs ADD COLUMN verify_email TEXT;
ALTER TABLE issuer_orgs ADD COLUMN verify_email_confirmed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE issuer_orgs ADD COLUMN verify_code_hash TEXT;
ALTER TABLE issuer_orgs ADD COLUMN verify_code_expires TEXT;
ALTER TABLE issuer_orgs ADD COLUMN verify_code_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE issuer_orgs ADD COLUMN verify_codes_day TEXT;  -- jour (AAAA-MM-JJ) du compteur ci-dessous
ALTER TABLE issuer_orgs ADD COLUMN verify_codes_sent INTEGER NOT NULL DEFAULT 0;
