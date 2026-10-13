-- Détail des entreprises Telemo (13/10/2026, décision de Kevin) : la fiche détail de chaque fournisseur
-- (/um/usr/moveSupplierDetail.do?tin=<reg_number>) donne plus que la liste publique (NIF, forme juridique,
-- date d'inscription réelle, capital social, nombre d'employés, pays, email, site web, boîte postale,
-- téléphones, fax). Volontairement PAS collectés (décision de Kevin, risque de données personnelles) :
-- nom/pièce d'identité/nationalité du représentant légal, informations bancaires.
-- detail_fetched_at marque qu'une entreprise a déjà été lue (même si certains champs restent vides côté Telemo) :
-- le rattrapage ne relit jamais une ligne déjà marquée.
ALTER TABLE company_registry ADD COLUMN nif TEXT;
ALTER TABLE company_registry ADD COLUMN legal_form TEXT;
ALTER TABLE company_registry ADD COLUMN country TEXT;
ALTER TABLE company_registry ADD COLUMN registered_at TEXT;
ALTER TABLE company_registry ADD COLUMN capital_text TEXT;
ALTER TABLE company_registry ADD COLUMN employees INTEGER;
ALTER TABLE company_registry ADD COLUMN postal_box TEXT;
ALTER TABLE company_registry ADD COLUMN email TEXT;
ALTER TABLE company_registry ADD COLUMN website TEXT;
ALTER TABLE company_registry ADD COLUMN phone2 TEXT;
ALTER TABLE company_registry ADD COLUMN phone3 TEXT;
ALTER TABLE company_registry ADD COLUMN fax TEXT;
ALTER TABLE company_registry ADD COLUMN detail_fetched_at TEXT;
CREATE INDEX IF NOT EXISTS idx_company_registry_detail_pending ON company_registry (source, detail_fetched_at);
