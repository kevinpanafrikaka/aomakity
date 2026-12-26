-- Espace choisi à l'inscription (26/12/2026, décision de Kevin) : « Trouver et répondre aux AO » (soumissionnaire)
-- ou « Publier mes AO » (émetteur). NULL = compte créé avant cet écran (traité comme soumissionnaire).
ALTER TABLE users ADD COLUMN space TEXT CHECK (space IS NULL OR space IN ('soumissionnaire', 'emetteur'));
