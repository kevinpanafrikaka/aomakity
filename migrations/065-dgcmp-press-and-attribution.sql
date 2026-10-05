-- DGCMP, deuxième filet (05/10/2026, audit) : le flux DGCMP mélange des actualités qui ne mentionnent jamais
-- "DGCMP" dans leur titre ("Les VŒUX DU NOUVEL AN 2025...", "Sports/Culture : Labé vibre au rythme du Tournoi
-- Foot...", une loi de finances, une lettre circulaire, des communiqués ZMAO...) — comptées comme des AO "sans
-- date limite" alors que ce n'en sont pas. Règle identique à workers/extractor/src/notice-type.ts
-- (NOTICE_KEYWORD_PATTERN) : un vrai avis contient toujours au moins un de ces mots, scopé à src_dgcmp.
UPDATE tenders SET notice_type = 'info'
WHERE source = 'src_dgcmp' AND notice_type = 'opportunity' AND status = 'active'
  AND lower(title) NOT LIKE '%avis%' AND lower(title) NOT LIKE '%manifestation%'
  AND lower(title) NOT LIKE '%offre%' AND lower(title) NOT LIKE '%passation%'
  AND lower(title) NOT LIKE '%attribu%' AND lower(title) NOT LIKE '%marché public%'
  AND lower(title) NOT LIKE '%marches public%' AND lower(title) NOT LIKE '%marchés public%'
  AND lower(title) NOT LIKE '%marche public%' AND lower(title) NOT LIKE '%consultation%'
  AND lower(title) NOT LIKE '%sollicitation%' AND lower(title) NOT LIKE '%notification%'
  AND lower(title) NOT LIKE '%rectificatif%' AND lower(title) NOT LIKE '%résultat%'
  AND lower(title) NOT LIKE '%resultat%' AND lower(title) NOT LIKE '%procès%'
  AND lower(title) NOT LIKE '%proces%' AND lower(title) NOT LIKE '% pv %'
  AND lower(title) NOT LIKE '%sélection%' AND lower(title) NOT LIKE '%selection%'
  AND lower(title) NOT LIKE '%recrutement%' AND lower(title) NOT LIKE '%candidature%'
  AND lower(title) NOT LIKE '%consultant%' AND lower(title) NOT LIKE '%invitation%'
  AND lower(title) NOT LIKE '%qualification%' AND lower(title) NOT LIKE '%intérêt%'
  AND lower(title) NOT LIKE '%interet%' AND lower(title) NOT LIKE '%ppm%'
  AND lower(title) NOT LIKE '%accord-cadre%' AND lower(title) NOT LIKE '%accord cadre%';

UPDATE tenders SET status = 'excluded' WHERE source = 'src_dgcmp' AND notice_type = 'info' AND status = 'active';

-- "Notification d'accord de contrat..." (ex. src_dgcmp_11278) est une attribution déguisée (le marché est déjà
-- signé) : ajoutée au motif 'attribution' de notice-type.ts.
UPDATE tenders SET notice_type = 'attribution'
 WHERE source = 'src_dgcmp' AND notice_type = 'opportunity' AND title LIKE '%Notification d’accord%';
UPDATE tenders SET status = 'excluded'
 WHERE source = 'src_dgcmp' AND notice_type = 'attribution' AND status = 'active' AND title LIKE '%Notification d’accord%';
