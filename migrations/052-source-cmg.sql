-- Source Chambre des Mines de Guinée (02/10/2026, décision de Kevin) : union patronale du secteur minier (~80 sociétés membres). Sa rubrique
-- « Marchés et appels d'offres » (cmg.com.gn/publications#marches) est encore vide (exemples de modèle) : source branchée d'avance.
INSERT OR IGNORE INTO sources (id, name, url, type, active) VALUES
  ('src_cmg', 'Chambre des Mines de Guinée', 'https://www.cmg.com.gn/publications#marches', 'html', 1);
UPDATE sources SET slug = 'chambre-des-mines', initials = 'CMG', accent_color = '#B8860B', verified = 1, profile_public = 1,
  description = 'La Chambre des Mines de Guinée, union patronale du secteur minier depuis 1997 (près de 80 sociétés membres : producteurs, explorateurs et fournisseurs). Les consultations et appels d''offres que la Chambre et ses membres y publient sont relayés par AOMakity avec un lien vers l''avis d''origine.'
  WHERE id = 'src_cmg';
