# Fiches entreprises (attributaires) — revue terminée le 02/10/2026

Brouillons créés le 01/10/2026 à partir des avis d'attribution lus (`awards.winner`). Revue complète faite le
02/10/2026 (noms, montants, classification) en vérifiant chaque cas douteux contre sa source d'origine (PDF ARMP,
API Banque mondiale, page ISDB) plutôt que de deviner. **52 fiches publiques**, 5 personnes physiques jamais
publiées (règle du produit).

## Corrections faites

- **GUICOPRES-BTP** : deux attributions (RN6 Kankan-Kissidougou) affichaient 122 658 161 789 045 GNF au lieu de
  1 226 581 617 890 GNF — l'IA avait collé les centimes à la fin du nombre au lieu de les retirer (« 1 226 581 617
  890,45 GNF » lu comme un seul entier). Vérifié sur le PDF source. Même bug trouvé et corrigé sur l'attribution du
  Groupement GOPA Worldwide Consultants (19 093 281 EUR → 190 932 EUR, vérifié sur l'API Banque mondiale). Tous les
  autres montants EUR/USD et les montants GNF à centimes ont été revérifiés : aucune autre occurrence.
- **« BORE »** n'était pas le gagnant du marché RN32 Kouroussa-Norassoba-Niandankoro : le PV ARMP (29962) montre
  qu'« ENTREPRISE BORE CONSTRUCTION Seguicom BTP » était classée 2e, **non retenue**. Le vrai gagnant est
  **QG CONSTRUCTION UK LIMITED (QGMI)**, 209 000 000 EUR, attribution provisoire — fiche recréée, l'ancienne
  supprimée.
- **Doublon SOGEFEL Sarl** : une fiche avait été créée avec l'adresse complète collée au nom
  (« SOGEFEL Sarl — Almamya rue KA 038... ») au lieu de fusionner avec la fiche existante. Marché déplacé sur la
  bonne fiche, doublon supprimé.
- **KPMG GHANA** et **China Road and Bridge Corporation (CRBC)** avaient été classées « personne »/« inconnu » par
  erreur de la règle automatique (sigles courts tout en majuscules) — ce sont des entreprises connues, reclassées
  et publiées.
- **VIDA** et **MAISON MERE** semblaient être des erreurs d'extraction (VIDA ressemble au nom du logiciel acheté,
  MAISON MERE est une expression courante) — vérifiées sur l'API Banque mondiale : **ce sont bien les vrais noms
  des attributaires** (VIDA, société allemande basée à Munich ; MAISON MERE, ONG guinéenne avec son propre domaine
  email `maisonmere.net`). Publiées telles quelles (VIDA en entreprise, MAISON MERE en association).
- **Cinq milliards deux cent Socomind SARL** : erreur de lecture confirmée (un fragment du texte collé au vrai nom)
  → renommée **SOCOMIND SARL**.
- **6 groupements** publiés avec le nom tel qu'il apparaît à la source, nettoyé d'une adresse ou d'un numéro de
  référence ajoutés par erreur (ex. « Groupement CHIALI SERVICES / MTK SERVICES — Alger, lot 449... » → « Groupement
  CHIALI SERVICES /MTK SERVICES », conforme au champ officiel ISDB). Décision de Kevin (02/10/2026) : une fiche par
  groupement, pas une par membre.
- **Accents restaurés** sur les noms dont la source (API Banque mondiale) les avait perdus — seulement pour des mots
  non ambigus (SANTÉ, ÉDUCATION, GUINÉE, GÉNÉRALE, SOCIÉTÉ) ; aucun mot ajouté ou réordonné par supposition.

## Personnes physiques (5, jamais publiées)

Recrutements individuels de consultants par la Banque mondiale (UGP du PAAEG 2 et autres) — noms et intitulés de
poste cohérents, confirmés comme de vraies personnes, pas d'erreur à corriger. Règle du produit : une fiche
`kind = 'personne'` n'est jamais publique.

| Nom | Poste recruté |
|---|---|
| BOUBACAR SADIO SOW | Spécialiste en Passation de Marchés |
| IBRAHIMA KILL DIALLO | Spécialiste en Suivi & Évaluation |
| ISSIAGA CAMARA | Comptable |
| MAMADOU BAGNAN DIALLO | Spécialiste en Sauvegardes Environnementales |
| SIDIKI MARIAME KOUROUMA | Spécialiste en Genre et Inclusion Financière |

## Limite connue, pas corrigée

Le cas « BORE » montre qu'un PV d'attribution qui liste plusieurs soumissionnaires (retenu + non retenus) dans un
même tableau peut faire choisir le mauvais nom à l'IA. Une seule occurrence trouvée sur 58 fiches auditées, mais la
règle d'extraction (`enrichment/src/notice.ts`) ne distingue pas explicitement la colonne « retenu » des colonnes
« non retenus » — un prochain cas similaire n'est pas à exclure. Pas de correctif de fond apporté à l'extraction
cette fois (portée : nettoyage des données existantes, pas la pipeline).
