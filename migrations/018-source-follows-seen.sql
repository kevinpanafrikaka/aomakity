-- « Nouveautés » par source suivie (rangée de sources de l'accueil). NULL = jamais consulté depuis l'abonnement :
-- on compare alors à la date d'abonnement. À appliquer sur db-tenders.
ALTER TABLE source_follows ADD COLUMN last_seen_at TEXT;
