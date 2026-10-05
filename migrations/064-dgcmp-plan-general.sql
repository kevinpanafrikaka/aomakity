-- « Avis Général(e) de Passation des Marchés » (05/10/2026) : formule DGCMP non couverte par les motifs 'plan'
-- existants (plan de passation / prévisionnel / annuel / PPM) — c'est pourtant le même type de document (plan
-- annonçant les marchés à venir d'un organisme, pas un AO avec une date limite) : il restait classé 'opportunity'
-- sans jamais avoir de date limite. Règle identique à workers/extractor/src/notice-type.ts.
UPDATE tenders SET notice_type = 'plan'
 WHERE notice_type = 'opportunity'
   AND (title LIKE '%avis général de passation%' OR title LIKE '%avis general de passation%'
     OR title LIKE '%avis générale de passation%' OR title LIKE '%avis generale de passation%');

UPDATE tenders SET status = 'excluded' WHERE notice_type = 'plan' AND status = 'active'
   AND (title LIKE '%avis général de passation%' OR title LIKE '%avis general de passation%'
     OR title LIKE '%avis générale de passation%' OR title LIKE '%avis generale de passation%');
