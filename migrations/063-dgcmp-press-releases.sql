-- Communiqués de presse DGCMP mal classés en opportunité (04/10/2026) : "DGCMP/ Réunion de Direction",
-- "DGCMP / Présentation des vœux du Nouvel An...", aucun document, jamais une opportunité. Un vrai avis DGCMP
-- commence toujours par "Avis" ; un titre qui mentionne DGCMP sans ce mot est un communiqué. Règle identique à
-- workers/extractor/src/notice-type.ts (classifyNotice, type 'info'). Réversible : remettre notice_type='opportunity'
-- et status='active'.
UPDATE tenders SET notice_type = 'info'
 WHERE source = 'src_dgcmp'
   AND notice_type = 'opportunity'
   AND title LIKE '%DGCMP%'
   AND title NOT LIKE '%avis%';

UPDATE tenders SET status = 'excluded' WHERE notice_type = 'info' AND status = 'active';
