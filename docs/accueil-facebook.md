# Accueil connecté inspiré de Facebook (plan validé par Kevin le 29/09/2026)

Sources = « pages », AO = « publications », abonnements = « amis ». Mobile d'abord (l'essentiel du public), ordinateur en
3 colonnes. Décisions de Kevin : garder les onglets (Pour toi / Tous / Mes sources / Enregistrés) en haut du fil ; tout
reste visible pour les comptes Free (recherche illimitée, PDF compris).

## Structure
- **Barre du haut** : logo, recherche par mot-clé, menu du compte.
- **Barre du bas (mobile)** : Accueil, Recherche, Enregistrés, Sources, Moi.
- **Gauche (ordinateur)** : raccourcis (Pour toi, Tous, Mes sources, Enregistrés, Abonnement, Profil).
- **Centre** : rangée de sources (« stories », point vert = nouveaux AO depuis la dernière visite), onglets, filtres
  (secteur, région, type, échéance) + tri (récents / bientôt clôturés / populaires), fil en défilement continu.
- **Droite (grand écran)** : « Se terminent bientôt », « Populaires cette semaine », « Sources à suivre », carte Pro.
- **Carte d'AO** : source + « il y a X », étiquettes, titre, résumé, badge d'échéance (« Nouveau », « Se termine dans
  3 jours »), compteurs (seuil 2), Enregistrer, Partager.

## Plan
1. Structure + mobile : barres, rangée de sources, défilement continu, badges d'échéance.
2. Recherche, filtres, tri (API : `q`, `sort=recent|deadline|popular`, `deadlineWithin`).
3. Colonne de droite (échéances, populaires, suggestions) ; nouveautés par source (`source_follows.last_seen_at`,
   migration 018, `new_count` sur les sources, `POST /tenders/sources/:slug/seen`).
4. (Ensuite) score de pertinence pour « Pour toi », notifications par source, écran « Mes alertes ».

## Avancement (29/09/2026)
Étapes 1 à 3 **réalisées et déployées** (structure, mobile, recherche, filtres, tri, colonne de droite, nouveautés par
source). **Limite connue (traitée ensuite, voir CLAUDE.md)** : `tenders.deadline_at` n'était jamais renseigné (aucune extraction de date limite dans
`extractor` ni `enrichment`, 0 AO sur 374). Badges d'échéance, filtre « Échéance », tri « Bientôt clôturés » et carte
« Se terminent bientôt » sont prêts mais restent vides tant que l'IA n'extrait pas la date limite (à faire : champ dans
le prompt d'enrichment + rattrapage `classifyOnly`). Étape 4 (score de pertinence, alertes) à faire.

**Étape 4 (30/09/2026)** : classement par pertinence dans « Pour toi » (`sort=relevance`) et écran « Mes alertes »
(`/alertes`) réalisés ; rapport quotidien borné (2 jours, 40 AO, AO encore ouverts). Reste : notifications par source
suivie (instantané / quotidien / jamais).
