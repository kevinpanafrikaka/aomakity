# AOMakity, réseau social des appels d'offres (chantier en attente)

**Statut (29/09/2026)** : première tranche **réalisée et déployée** sur demande de Kevin (« exécute-le ») : compteurs
(vues, téléchargements, enregistrés, partages, seuil 2), page AO `/ao/:id` partageable, enregistrer/partager sur chaque
AO, « Suivre » une source, onglets « Mes sources » et « Enregistrés » dans `/app`. Migration 017 (`tender_events`,
`source_follows`). API : `POST /tenders/:id/event`, `POST /tenders/sources/:slug/follow`, `GET /tenders/sources/followed`.
Restent : fil « Pour toi » par score de pertinence, notifications par source / « Mes alertes » (sections « Ensuite »).

## Interactions sur chaque AO
- **Vues** : comptées à l'ouverture, une fois par personne et par jour (visiteurs non connectés inclus, via un
  identifiant anonyme ; robots et aperçus WhatsApp exclus).
- **Téléchargements** du PDF (option : clics sur « Voir l'annonce »).
- **Enregistrés** (favoris) et **partages** (clic sur « Partager sur WhatsApp »).
- Seuil d'affichage : **à partir de 2** (choix de Kevin) ; en dessous, rien n'est affiché (ou « Nouveau »). Réglage
  unique dans le code.
- Stockage : table de compteurs par AO et par jour dans `db-tenders` (permet « populaire cette semaine » et un
  éventuel poids dans le score « Pour toi »). Totaux seulement : personne ne voit qui a consulté quoi.
- Icônes : série maison validée par Kevin, déjà dans `frontend/src/components/icons/InteractionIcons.tsx`
  (`ViewsIcon`, `DownloadsIcon`, `SavesIcon`, `SharesIcon` ; trait arrondi + détail lime). Pas encore utilisées.

## Sources (fiches-sources déjà en ligne)
- Bouton **Suivre** sur chaque fiche, nombre d'abonnés, onglet « Mes sources » dans `/app`.
  Recommandation : suivre ouvert à tous ; alertes email réservées à Pro et Entreprise.
- Totaux de vues et téléchargements par source.

## Ensuite
- Fil « Pour toi » classé par score de pertinence (secteur, région, type, sources suivies, fraîcheur, date limite).
- Notifications par source (instantané / quotidien / jamais), avec l'écran « Mes alertes ».
- Plus tard : publications des sources sur leur fiche. Pas de « j'aime », commentaires ni messagerie pour l'instant.
