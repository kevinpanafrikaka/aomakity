-- Addendums et avis de prorogation pris pour des appels d'offres (22/10/2026).
-- Leur titre est celui de l'avis d'origine ; seul l'en-tête du document dit « ADDENDUM ». Ils sont désormais détectés à la
-- lecture (enrichment/src/notice.ts noticeKindFromText) et par le titre (extractor/src/notice-type.ts). Rattrapage des 9 déjà en base :
-- écartés comme les autres rectificatifs (réversible : remettre notice_type = 'opportunity' et status = 'active').
-- À appliquer sur db-tenders. Ensuite, envoyer { tenderId, pdfKey: pdf_url, noticeOnly: true } sur enrichment-queue pour chacun.
UPDATE tenders
SET notice_type = 'rectificatif', status = 'excluded', notice_processed = 0, updated_at = datetime('now')
WHERE notice_type = 'opportunity'
  AND id IN ('src_dgcmp_15302','src_dgcmp_15401','src_dgcmp_2145735362','src_armp_30783','src_jaoguinee_7928','src_armp_30821',
             'src_dgcmp_15739','src_oboulot_4f779978-cf14-4021-8691-54e9e376aaf6','src_armp_30835');
