# Base nationale des entreprises de Guinée — pistes (03/10/2026)

Objectif de Kevin : préparer une base de **toutes** les entreprises de Guinée (pas seulement les 52 attributaires
de `firms`). À utiliser plus tard.

## Registre du commerce (RCCM / OHADA)
- Portail `rccm.ohada.org` (Grails/Tomcat) : **aucune API publique**. Produits payants (extraits, abonnement
  11 000 FCFA/an) ; la recherche semble réservée aux comptes connectés ; résultats vides en accès libre.
  Pas de contournement.

## DGI — Listes des contribuables fiscalement actifs (CFA)
- Page : `https://dgi.gov.gn/home-3/` — 33 listes mensuelles, **mars 2019 → janvier 2022** (la plus récente :
  `LISTE-DES-CFA-JANVIER-2022.pdf`). Les documents publiés après sont des lois, quittances, circulaires.
- Formats : déc. 2021 = `ANNEE | NIFP | NIF | RAISON_SOCIALE | SIGLE | GESTION | CODE_G | ACTIVITE` ; janv. 2022 =
  `N° | ANNEE | NIFp | Raison sociale | Centre (CIGE|CIME)`.
- Analyse faite : 2 672 lignes (déc. 2021) + 1 318 (janv. 2022) extraites ; 10 des 52 fiches `firms` retrouvées,
  dont 5 sûres (SOGEFEL NIF 672291564, Africa Germany S.A, Alliance Studio Graphics SARL, EGTP, TRANSWEST SAS).
  Efficience Globale absente des deux listes.
- `dgi.gov.gn/` (accueil) répond une page anti-robot (202) : non contournée. `etax.gov.gn` répond, annuaire non vérifié.
- Plan possible : table (NIF, nom, sigle, activité, centre, première/dernière apparition) à partir des 33 PDF,
  rapprochée des `firms` ; noter NIF + « existence confirmée par la DGI » pour les correspondances sûres.
