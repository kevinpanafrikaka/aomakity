-- Type d'avis (30/09/2026) : 'opportunity' (vrai appel d'offres) ou avis à masquer : 'attribution', 'plan', 'rectificatif'.
-- Les avis à masquer passent en status = 'excluded' (conservés en base, réversible : remettre 'active').
-- Règles identiques à workers/extractor/src/notice-type.ts (SQLite LIKE est insensible à la casse pour l'ASCII seulement :
-- les variantes accentuées sont listées).
ALTER TABLE tenders ADD COLUMN notice_type TEXT NOT NULL DEFAULT 'opportunity';

UPDATE tenders SET notice_type = 'plan'
 WHERE title LIKE '%plan de passation%' OR title LIKE '%plan prévisionnel%' OR title LIKE '%plan previsionnel%'
    OR title LIKE '%plan annuel%' OR title LIKE '%PPM%';

UPDATE tenders SET notice_type = 'attribution'
 WHERE notice_type = 'opportunity'
   AND (title LIKE '%attribu%' OR title LIKE '%résultat%' OR title LIKE '%resultat%' OR title LIKE '%procès-verbal%'
     OR title LIKE '%proces-verbal%' OR title LIKE '%procès verbal%' OR title LIKE '%proces verbal%' OR title LIKE '%PV %'
     OR title LIKE '%adjudicat%');

UPDATE tenders SET notice_type = 'rectificatif'
 WHERE notice_type = 'opportunity'
   AND (title LIKE '%rectificatif%' OR title LIKE '%prorogation%' OR title LIKE '% report %' OR title LIKE '%reporté%'
     OR title LIKE '%annulation%' OR title LIKE '%infructueu%' OR title LIKE '%erratum%' OR title LIKE '%additif%'
     OR title LIKE '%modificatif%');

UPDATE tenders SET status = 'excluded' WHERE notice_type <> 'opportunity' AND status = 'active';
