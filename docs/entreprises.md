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

## Nationale / internationale (02/10/2026, demande de Kevin)

Question de Kevin : « est-ce que ces entreprises ont eu un AO en Guinée ? » — oui, c'est garanti par construction
(toutes les sources collectées sont des avis guinéens ou ciblant la Guinée). Mais gagner un marché en Guinée
n'implique pas que l'entreprise soit guinéenne : un marché financé par la Banque mondiale, l'ISDB ou l'EBID est
presque toujours ouvert à l'appel d'offres international par leurs propres règles. Colonne `firms.origin`
(migration 057), posée à la main après vérification de **chaque** fiche contre sa source d'origine (jamais devinée
depuis le seul nom — l'exemple "KPMG GHANA" montre bien qu'un nom à consonance étrangère est parfois guinéen, et
inversement un nom neutre comme "VIDA" ou "MAISON MERE" peut être une vraie entreprise étrangère/association
guinéenne).

**16 internationales sur 52** :

| Entreprise | Pays | Source vérifiée |
|---|---|---|
| VIDA | Allemagne | API Banque mondiale |
| GROUPEMENT GOPA WORLDWIDE CONSULTANTS... | Allemagne | API Banque mondiale |
| GROUPEMENT GEC INTER & GROUPE SAGE-C SARL | Bénin | API Banque mondiale |
| Groupement Alpha Consult*/2M Consult | Mauritanie | Page ISDB |
| Groupement CHIALI SERVICES /MTK SERVICES | Algérie | Page ISDB |
| KPMG GHANA | Ghana | Nom + page EBID |
| China Road and Bridge Corporation (CRBC) | Chine | Notoriété + page ISDB |
| China Civil Engineering Construction Corporation (CCECC) | Chine | Notoriété + page ISDB |
| QG CONSTRUCTION UK LIMITED (QGMI) | Royaume-Uni | PV ARMP (29962) |
| ODYSSEY ENERGY SOLUTIONS INC | États-Unis | API Banque mondiale |
| SOCIETE TOMATE | France | API Banque mondiale |
| MAZARS et Cabinet NIMBACONSEIL | Sénégal | PV ARMP (29896), nationalité du groupement précisée |
| KAMA SA | Mali | Page ISDB |
| EMAK-SARL | Mali | Page ISDB |
| FSE GROUPEMENT | Belgique | Page ISDB |
| MATIERE SA-IC TRANSPORT | France | Notification AGEROUTE (29998) |

**36 nationales** : toutes les autres fiches publiques, chacune vérifiée avec une adresse guinéenne dans son PV
ARMP ou le champ `Country` de l'API Banque mondiale (Conakry, Coyah, Boké, Matam, Ratoma, Kaloum...).

Affiché sur la fiche (sous le type) et sur la liste (dans la ligne, juste après le type).

## Logos (02/10/2026, demande de Kevin)

Aucune source ne fournit de logo pour les entreprises (contrairement aux émetteurs, où O'boulot en donnait).
Recherche ponctuelle (pas de pipeline automatique) sur les 16 internationales — les seules avec de vraies chances
d'avoir un site officiel. **11 trouvés et vérifiés** (logo pris sur le site officiel de l'entreprise, jamais un
logo similaire non confirmé) : KPMG Ghana, China Road and Bridge Corporation, China Civil Engineering Construction
Corporation, QG Construction UK Limited (QGMI), Odyssey Energy Solutions, Société Tomate, Matière SA-IC Transport,
EMAK-SARL, Groupement GOPA Worldwide Consultants, Groupement GEC Inter & Groupe Sage-C SARL (logo de GEC Inter,
membre principal), Mazars et Cabinet Nimbaconseil (logo du groupe Forvis Mazars après fusion). **5 sans résultat**
(aucune présence web fiable trouvée) : VIDA, Alpha Consult/2M Consult, Groupement Chiali/MTK Services, FSE
Groupement, Kama SA — gardent leur cercle à initiales colorées.

**Les 36 guinéennes cherchées aussi (02/10/2026, demande de Kevin)** : seulement **4 trouvés** (taux de réussite
~11 %, contre ~69 % pour les internationales — confirme l'attente : la plupart de ces petites entreprises n'ont
qu'une adresse Gmail, pas de site). Trouvés et vérifiés :
- **AFRICA GERMANY S.A** — logo sur son propre site `africa-germany.com`.
- **FIDEC IMPRIMERIE** et **SOGEFEL Sarl** — logos déposés par l'entreprise elle-même sur sa fiche Go Africa Online
  (annuaire d'entreprises guinéen).
- **GUICOPRES-BTP** — logo du Groupe Guicopres (dont Guicopres-BTP est la filiale bâtiment/travaux publics), trouvé
  sur `groupe-guicopres.com`.

Les 32 autres n'ont donné aucun résultat exploitable malgré la recherche individuelle de chacune : pas de site, pas
de fiche d'annuaire avec logo, souvent aucune trace en ligne au-delà du PV d'attribution lui-même. Gardent leur
cercle à initiales colorées.

## Limite connue, pas corrigée

Le cas « BORE » montre qu'un PV d'attribution qui liste plusieurs soumissionnaires (retenu + non retenus) dans un
même tableau peut faire choisir le mauvais nom à l'IA. Une seule occurrence trouvée sur 58 fiches auditées, mais la
règle d'extraction (`enrichment/src/notice.ts`) ne distingue pas explicitement la colonne « retenu » des colonnes
« non retenus » — un prochain cas similaire n'est pas à exclure. Pas de correctif de fond apporté à l'extraction
cette fois (portée : nettoyage des données existantes, pas la pipeline).
