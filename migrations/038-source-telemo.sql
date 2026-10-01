-- Source Telemo (01/10/2026) : plateforme officielle de l'État guinéen pour les marchés publics (lancée en novembre 2025 avec le Rwanda).
-- Première tranche : les plans de passation (marchés PRÉVUS par chaque autorité contractante), stockés dans planned_procurements
-- (page « À venir »). Les vrais avis d'appel d'offres de Telemo (1 seul le 01/10/2026) viendront dans un second temps.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_telemo', 'Telemo', 'https://telemo.gov.gn/eb/bpp/selectPageProcurementPlan.do?menuId=EB01010100&leftTopFlag=l', 'html', 1);
UPDATE sources SET slug = 'telemo', initials = 'TL', accent_color = '#046D46', verified = 1, profile_public = 1,
  description = 'Telemo : plateforme officielle de l''État guinéen pour la gestion des marchés publics. AOMakity en relaie les plans de passation (marchés prévus par chaque ministère et organisme) dans « À venir », puis les appels d''offres qui y seront publiés.'
  WHERE id = 'src_telemo';

-- planned_procurements accueille aussi les lignes de plans venues d'une source structurée (Telemo) : référence officielle, méthode et dates prévues.
ALTER TABLE planned_procurements ADD COLUMN source_id TEXT;
ALTER TABLE planned_procurements ADD COLUMN external_ref TEXT;      -- référence du marché dans le plan (ex. P000022/2026/015ANRU)
ALTER TABLE planned_procurements ADD COLUMN method TEXT;            -- méthode de passation (Demande de cotation, Appel d'offres national ouvert…)
ALTER TABLE planned_procurements ADD COLUMN deadline_at TEXT;       -- date limite de dépôt des offres PRÉVUE, AAAA-MM-JJ
ALTER TABLE planned_procurements ADD COLUMN award_at TEXT;          -- publication de l'attribution provisoire prévue
ALTER TABLE planned_procurements ADD COLUMN sign_at TEXT;           -- signature prévue
ALTER TABLE planned_procurements ADD COLUMN start_at TEXT;          -- début prévu
ALTER TABLE planned_procurements ADD COLUMN buyer_id TEXT;          -- fiche acheteur (buyers.id)
ALTER TABLE planned_procurements ADD COLUMN source_url TEXT;
ALTER TABLE planned_procurements ADD COLUMN updated_at TEXT;
CREATE UNIQUE INDEX idx_planned_ext ON planned_procurements(source_id, external_ref);
CREATE INDEX idx_planned_deadline ON planned_procurements(deadline_at);
CREATE INDEX idx_planned_buyer ON planned_procurements(buyer_id);
