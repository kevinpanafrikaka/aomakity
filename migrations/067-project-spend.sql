-- Montant déjà dépensé sur un projet (08/10/2026, demande de Kevin) : d-portal expose `spend_eur` dans la même
-- requête que `commitment_eur` (budget_eur) déjà collecté, zéro appel API supplémentaire. Vérifié en direct :
-- pas de vraie série datée de décaissements disponible dans cette source (la table `transaction` n'existe pas
-- côté d-portal), donc pas de courbe dans le temps possible — juste cet instantané « engagé vs dépensé ».
ALTER TABLE dev_projects ADD COLUMN spend_eur REAL;
