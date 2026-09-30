-- Titre lisible (30/09/2026) : les titres ARMP sont des noms de fichier (« MSHP - AAOR », « AMI PLUDOC DU 09-10-2025 SIGNER »).
-- display_title est écrit par l'IA à partir du texte du document ; le titre d'origine reste dans title.
ALTER TABLE tenders ADD COLUMN display_title TEXT;
