-- Fiches publiques des sources (« comptes » dédiés, créés et gérés par AOMakity, sans email ni mot de passe).
-- Décision de Kevin (29/09/2026) : chaque source de AOMakity a sa fiche ; si un litige survenait, on pourrait proposer
-- à la source de reprendre la gestion de sa fiche (managed_by passerait de 'makony' à 'source').
-- À appliquer sur db-tenders. Toute nouvelle source reçoit une fiche par défaut (collector/src/ensure-profile.ts).
ALTER TABLE sources ADD COLUMN slug TEXT;
ALTER TABLE sources ADD COLUMN description TEXT;
ALTER TABLE sources ADD COLUMN accent_color TEXT;
ALTER TABLE sources ADD COLUMN initials TEXT;
ALTER TABLE sources ADD COLUMN managed_by TEXT NOT NULL DEFAULT 'makony' CHECK (managed_by IN ('makony', 'source'));
ALTER TABLE sources ADD COLUMN handover_note TEXT;          -- note interne : à qui proposer la reprise, conditions...
ALTER TABLE sources ADD COLUMN profile_public INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX idx_sources_slug ON sources(slug) WHERE slug IS NOT NULL;

UPDATE sources SET slug = 'armp', initials = 'AR', accent_color = '#1E6091',
  description = 'Autorité de Régulation des Marchés Publics de Guinée : avis d''appels d''offres, décisions et plans de passation des marchés publics.'
  WHERE id = 'src_armp';
UPDATE sources SET slug = '224business', initials = '24', accent_color = '#9A5B13',
  description = 'Site d''actualité économique guinéen. Relaie des appels d''offres et des consultations, souvent lancés par des organisations internationales et des ONG.'
  WHERE id = 'src_224business';
UPDATE sources SET slug = 'jaoguinee', initials = 'JA', accent_color = '#6A4C93',
  description = 'Journal des Appels d''Offres (JAO) : avis d''appels d''offres publiés en Guinée.'
  WHERE id = 'src_jaoguinee';
UPDATE sources SET slug = 'oboulot', initials = 'OB', accent_color = '#C2410C',
  description = 'Plateforme d''emploi et d''opportunités : appels d''offres et consultations, y compris ceux relayés depuis DigiJob Guinée.'
  WHERE id = 'src_oboulot';
UPDATE sources SET slug = 'dgcmp', initials = 'DG', accent_color = '#1F7A5A', profile_public = 0,
  description = 'Direction Générale du Contrôle des Marchés Publics. Collecte désactivée pour l''instant.'
  WHERE id = 'src_dgcmp';
