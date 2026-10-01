# AOMakity (anciennement Makony)

**Renommage du 29/09/2026** : le produit s'appelle désormais **AOMakity** (« Makity » = marché en soussou, décision de
Kevin). Tout ce que voient les utilisateurs (site, emails, pages légales, reçu, CSV) dit AOMakity. **Noms techniques
volontairement conservés** « makony » : comptes/ressources Cloudflare (workers, `*.makony.workers.dev`, D1, R2
`makony-raw`/`makony-pdfs`, files), cookies `makony_*_token`, clés sessionStorage `makony:*`, valeur `managed_by='makony'`
en base, dépôt GitHub. Le domaine `aomakity.com` (libre le 29/09/2026) sera acheté **quand l'app sera finie** (Kevin) :
d'ici là le site reste sur `frontend.makony.workers.dev`. Les tests de prononciation soussou, la vérification de marque
(OAPI) et des comptes sociaux restent à faire. Le compte Cloudflare (id `ff46e790…`) a été renommé **AOMakity** par Kevin le 29/09/2026 (vérifié : liens et API inchangés) ; son sous-domaine workers.dev reste `makony` (à changer seulement avec le vrai domaine). Dans ce fichier, « Makony » désigne l'ancien nom ou ce sous-domaine.

Plateforme d'agrégation d'appels d'offres (publics et privés) pour la Guinée. Centralise les
AO de plusieurs sources officielles, les résume par IA, et alerte les entreprises abonnées
quand une opportunité correspond à leur secteur/région (email, WhatsApp pour Entreprise).

Développé par **Kevin** (fondateur solo, ~15-20h/semaine disponibles) sous la société
**PaanaHub** (domaine `paanahub.com`, pas encore acheté). Construit en binôme avec Claude
depuis fin septembre 2026.

**Règle stricte** : ne jamais mentionner "PaanaHub" dans le frontend/UI (footer, pages,
emails) sauf demande explicite de Kevin. Le produit s'appelle "AOMakity", point.

## Où trouver les choses

- Code réel : `C:\Users\Kevin Panafrikaka\Makony` (ce repo, pas OneDrive)
- Repo GitHub : `github.com/kevinpanafrikaka/makony` (privé) — **pousser après chaque
  changement terminé, sans demander confirmation** (préférence explicite de Kevin)
- **Déploiement Cloudflare automatique** (préférence explicite de Kevin, 28/09/2026) : dès
  qu'un changement touchant un worker ou le frontend est poussé sur GitHub, le déployer
  aussi sur Cloudflare dans la foulée (`wrangler deploy` avec le bon mapping de token, voir
  gotcha ci-dessous), sans attendre de confirmation — sauf si `CLOUDFLARE_API_TOKEN_MAKONY`
  n'est pas disponible dans la session (cas des sessions cloud fraîches), auquel cas le
  signaler et pousser quand même sur GitHub. Toujours vérifier le déploiement par un appel
  réel (curl sur l'URL déployée) plutôt que de faire confiance au seul code de sortie de
  `wrangler`. Pour le frontend, reconstruire avec les vraies variables de prod
  (`VITE_API_URL=https://api-gateway.makony.workers.dev`, `VITE_GOOGLE_CLIENT_ID` — demander
  la valeur si elle n'est pas déjà connue de la session) avant `wrangler deploy`.
- Cahier des Charges Makony (spec complète, éditable) :
  https://claude.ai/code/artifact/9db0eebc-e32b-4c39-8efe-4fe08fe77de2
- Cahier des Réalisations Makony (diagramme d'architecture interactif, suivi d'avancement) :
  https://claude.ai/code/artifact/31a43aa1-f208-4a00-a7f7-f2327bc67ffa
  - Si le compte claude.ai qui ouvre ces liens n'est pas celui qui les a publiés, il ne pourra
    les lire que si Kevin les a partagés (bouton "Partager" sur la page de l'artefact) — et ne
    pourra jamais les modifier directement (republier sa propre copie à la place).
- Cahier des Réalisations Makony (diagramme d'architecture interactif, suivi d'avancement) :
  artefact claude.ai séparé, même remarque

## Architecture

Monorepo pnpm (`pnpm-workspace.yaml`) : 12 Cloudflare Workers (`workers/*`) + 1 frontend
(`frontend/`, React/Vite/Tailwind).

**Workers** (tous déployés, tous sans préfixe `makony-` dans leur nom Cloudflare) :
`api-gateway` (façade publique unique, CORS, routage), `auth` (inscription/connexion/JWT),
`user` (profil/entreprise/alertes), `tenders` (recherche/détail/favoris/export CSV),
`collector` (scraping/API des 4 sources actives), `extractor` (normalisation + stockage PDF),
`enrichment` (résumé IA + classification région), `ocr` (transcription des PDF scannés),
`ai-gateway` (seul point d'accès aux fournisseurs IA), `notification` (emails/WhatsApp,
digests), `payment` (ChapChapPay), `monitoring` (health checks + Tail Worker).

**5 bases D1** : `db-users`, `db-tenders`, `db-payments`, `db-monitoring`, `db-ai` — **jamais
de JOIN cross-DB**, la logique de croisement (ex: alertes) se fait côté application.

**2 buckets R2** : `makony-raw` (JSON brut collecté), `makony-pdfs` (PDF téléchargés).

**Décision d'architecture tranchée, ne pas re-proposer un monolithe** : Kevin a explicitement
choisi de garder les 12 workers en microservices malgré la complexité pour un solo dev
pré-revenue. Concentre l'aide sur bien l'implémenter, pas sur la remettre en question.

### Renfort IA sur le compte Efficience Globale

`workers/ai-gateway-ef` est déployé sur le compte **Efficience Globale** (id `855c2132…`,
token `CLOUDFLARE_API_TOKEN_EFFICIENCE`, `account_id` épinglé dans son `wrangler.toml`) — pas
sur Makony. Le quota gratuit Workers AI (10 000 neurons/jour) est par compte : `ai-gateway`
(Makony) essaie d'abord son Workers AI local, puis ce renfort en HTTPS (secret partagé
`REMOTE_GATEWAY_SECRET` côté Makony = `SHARED_SECRET` côté EF, posés via `wrangler secret put`),
puis DeepSeek. Couvre `/generate` et `/ocr-image` (le gros consommateur). Ce worker n'est PAS
l'un des 12 workers Makony. Sans le plan Workers Paid, ça double seulement le quota.

### OCR des PDF scannés (29/09/2026)

Chemin : `enrichment` (texte < 200 caractères) → `ocr-queue` → `ocr` → `ai-gateway /ocr-image` → `enrichment-queue`.
- `ocr` extrait d'abord les **photos JPEG déjà contenues dans le PDF** (`extract-images.ts`, filtre
  `/DCTDecode`, fenêtre de 4 Mo, pages de plus de 60 Ko, 3 pages max), sans navigateur. Vérifié sur 7 PDF
  réels d'ARMP et JAO Guinée : 6 sur 7. Sinon repli sur le rendu par navigateur (Browser Rendering).
- Browser Rendering en plan Free : **10 min/jour, 3 navigateurs simultanés, 1 nouveau navigateur / 20 s**
  (429 « Rate limit exceeded » ou « Browser time limit exceeded for today »). File `ocr-queue` : 1 message à la
  fois, 20 tentatives, attente croissante.
- `ai-gateway /ocr-image` : Workers AI local → renfort Efficience Globale → **DeepSeek** (`deepseek-flash`,
  qui accepte les images : `image_url` en data URL, JPEG/PNG/GIF/WebP, pas de PDF). Usage journalisé sous
  `deepseek-flash@ocr`. Le modèle vision de Meta exige d'accepter sa licence sur **chaque** compte Cloudflare
  (erreur 5016) : non fait sur Efficience Globale, donc le renfort ne peut pas faire d'OCR.
- Le compteur « neurones » du tableau de bord Cloudflare (0/10k) n'a pas correspondu au refus 4006 constaté le
  29/09/2026 sur Makony : ne pas s'y fier pour déduire que Workers AI local répond.

**Auth** (29/09/2026) : email **nouveau** → code à 6 chiffres (10 min, 5 essais) envoyé AVANT la création du
compte (`/signup/send-code`, `/signup/verify-code`, table `pending_signups`), puis `/register` exige le ticket
remis. Réinitialisation du mot de passe : code à 6 chiffres aussi (`password_reset_*`, migration 010). Plus aucun
lien dans les emails d'authentification. Emails normalisés en minuscules.

### Renfort navigateur (29/09/2026)

`workers/ocr-render-ef` (compte Efficience Globale, secret partagé `REMOTE_RENDER_SECRET` côté Makony / `SHARED_SECRET`
côté EF) rend les PDF en images quand Browser Rendering de Makony refuse (429, quota du jour). Sert aux scans à couches
(image CCITT/JBIG2 pour le texte + JPEG de fond) : `extract-images.ts` renvoie alors `[]` pour laisser le navigateur
faire, car lire seulement le JPEG donnerait un fond vide. Les JPEG enveloppés en `/FlateDecode` sont décompressés.
Piège : la limite CPU du plan Free (« exceeded CPU time limit », 503) interdit les boucles base64 en JS — utiliser
`Buffer` et des réponses binaires.

### Type de marché et profil utilisateur (29/09/2026)

- `tenders.procurement_type` (migration 012) : Fournitures / Travaux / Services / Consultance, posé par `enrichment`
  (≠ `market_type`, qui vaut `appel_offres` ou `attribution`). Rattrapage : message `classifyOnly` sur enrichment-queue
  (ni PDF, ni notification). Filtre `procurementType` et `GET /tenders/procurement-types`, `GET /tenders/count`.
- Formulaire de profil (`/profil`, spec dans `docs/formulaire-profil.md`, textes dans `docs/annonces-onboarding.md`) :
  profil utilisateur pour tous les forfaits, profil Organisation (`/api/organisation`) seulement pour Entreprise et
  exigé par `payment/initiate` avant paiement. « Ville » = préfecture (Conakry : 13 communes, choix de Kevin, sources
  contradictoires sur Kagbélen/Sanoyah/Manéah). Migration 013. Les choix complets restent dans `profile_*` ; les
  alertes (`alert_*`) sont rognées à 3 secteurs / 2 régions au passage à Pro (`user/internal.ts`).
- Tunnel de paiement (29/09/2026) : `/abonnement` (forfait, durée mensuel/annuel, profil Organisation intégré pour
  Entreprise) → ChapChapPay → `/paiement/retour` (interroge `/status`, le webhook peut arriver quelques secondes plus
  tard). `payment` : prix mensuel/annuel dans `plans.ts`, renouvellement du même forfait = ajout à la fin de la
  période en cours, cron quotidien `0 3 * * *` qui expire les abonnements écoulés (`subscription.ts`, renvoie le
  compte en Free), migration 014 (`transactions.period`). Email de confirmation/reçu envoyé par le webhook
  (`notification/send-payment-confirmation`, échec journalisé sans faire échouer le webhook). L'expéditeur des emails
  est encore `kevinkandet05@gmail.com` (Brevo) : les réponses arrivent chez Kevin. WhatsApp n'est PAS encore
  disponible pour Entreprise (reporté) : ne pas l'annoncer comme actif.
- Abonnement (`/compte`, 29/09/2026) : historique des paiements (`GET /payment/transactions`) et résiliation
  (`POST /payment/cancel`, réversible par `/payment/resume`, migration 015). Pas de prélèvement automatique : résilier =
  marquer l'abonnement `cancelled`, l'accès reste jusqu'à `current_period_end`, puis le cron le fait expirer. Pas de
  politique de remboursement définie (à écrire dans les CGU).
- Pas encore fait : tableau de bord « Pour toi » plus poussé (score de recommandation), passage de ChapChapPay en
  Production (autre clé API), email de confirmation de résiliation.

### Fiches-sources (29/09/2026)

Chaque source de collecte a une **fiche publique** (« compte » dédié, ni email ni mot de passe) : colonnes `slug`,
`description`, `accent_color`, `initials`, `managed_by` (`makony` | `source`), `handover_note`, `profile_public` sur
`db-tenders.sources` (migration 016). Décision de Kevin : **toute nouvelle source reçoit une fiche** (créée par défaut
par `collector/src/ensure-profile.ts` avant la collecte, à compléter ensuite à la main) ; Makony les crée et les gère,
et en cas de litige on pourrait proposer à la source de reprendre sa fiche (`managed_by` passe à `source`). Pastilles
de couleur + initiales, pas de logo tant qu'une source n'a pas donné son accord. API : `GET /tenders/sources`,
`GET /tenders/sources/:slug`, filtre `sources=slug1,slug2` sur `/tenders`. Frontend : `/sources`, `/sources/:slug`
(publiques), pastille sur chaque AO et filtre par source dans `/app`.

### Réseau social des appels d'offres (première tranche déployée le 29/09/2026)

Compteurs (vues = une par personne et par jour, téléchargements du PDF, enregistrés, partages ; affichés à partir de 2,
`MIN_COUNT_DISPLAY` dans `frontend/src/lib/api.ts`), icônes maison (`components/icons/InteractionIcons.tsx`), page AO
publique `/ao/:id`, « Suivre » une source, onglets « Mes sources » et « Enregistrés ». Données dans `db-tenders`
(`tender_events`, `source_follows`, migration 017) ; visiteurs anonymes = identifiant aléatoire en localStorage
`makony:visitor`, jamais exposé, robots exclus. Reste à faire : fil « Pour toi » par score, notifications par source.
Détails dans `docs/reseau-social.md`.

Accueil connecté `/app` refait style Facebook (barre du haut + recherche, raccourcis à gauche, rangée de sources, onglets,
filtres, fil infini, colonne de droite ; plan et avancement dans `docs/accueil-facebook.md`). API `/tenders` : `q`,
`sort=recent|deadline|popular`, `deadlineWithin`, `sources` ; migration 018 (`source_follows.last_seen_at`).
**Date limite** (`deadline_at`, 29/09/2026) : extraite par `enrichment` (champ `deadline` du prompt principal, rejetée si ≤ date de publication ou hors 2025–2031) ; rattrapage des AO existants par message `deadlineOnly` sur enrichment-queue (texte en base + PDF si texte court). Beaucoup d'AO ne mentionnent aucune date limite : le taux de réussite est partiel. **O'boulot fournit la date limite officielle** (`date_expiration` du JSON brut, lue par `extractor/src/parse/oboulot.ts` via `deadline.ts`, 166 sur 172 le 30/09/2026) ; elle prime sur l'IA (`COALESCE(deadline_at, ?)` dans enrich.ts). **Les AO clôturés sont masqués par défaut** (30/09/2026, décision de Kevin) : `tenders/list.ts` ajoute `(deadline_at IS NULL OR date(deadline_at) >= date('now'))` sauf `includeClosed=1` (option « Avec clôturés » du menu Échéance) ; idem pour `/tenders/count`, les totaux des sources et l'export. Calculé à la lecture, aucun statut modifié. 374 AO au total → 174 visibles. **Avis qui ne sont pas des opportunités** (30/09/2026, décision de Kevin) : attributions, PV, plans de passation (PPM), rectificatifs (report, prorogation, annulation…) sont détectés par leur titre (`extractor/src/notice-type.ts`, mêmes règles en SQL dans `migrations/022-notice-type.sql`), stockés avec `notice_type` ≠ `opportunity` et `status = 'excluded'` (réversible : remettre `active`), donc masqués partout (tous les filtres utilisent `status = 'active'`), jamais résumés par l'IA ni notifiés. **Exploitation des avis écartés** (30/09/2026, migration 023) : message `noticeOnly` sur enrichment-queue → `enrichment/src/notice.ts` lit le PDF (OCR si scanné), l'IA en tire des faits (jamais inventés : le nom du gagnant doit figurer dans le texte) → tables `awards` (résultats), `planned_procurements` (plans de passation, 30 lignes max par plan), `tender_updates` (rectificatifs). Rattachement à l'AO d'origine par numéro de référence, sinon par mots distinctifs communs (règle stricte, mots génériques ignorés : un premier essai avait fermé un mauvais AO). Report/prorogation avec nouvelle date → `deadline_at` de l'AO mis à jour ; annulation → `status='cancelled'` ; attribution → `status='closed'` (réversible). API publiques `GET /tenders/awards` et `/tenders/planned` (`q`, `sector`, `page`), pages `/resultats` et `/a-venir` (liens dans les raccourcis de `/app`). `/tenders/awards` (Résultats) est réservé au forfait Entreprise (401 sans compte, 403 sinon, décision de Kevin 30/09/2026) ; `/tenders/planned` reste public. Le traitement est lent (~1 avis/min, quota IA). **Règle des 90 jours** (30/09/2026, appliquée sur décision de Kevin) : un AO sans date limite connue reste visible 90 jours après sa publication, puis est masqué comme un clôturé (même condition dans `tenders/list.ts`, `count.ts`, `sources.ts` et `notification/daily-digest.ts` ; `includeClosed=1` les remontre). 102 → 75 AO visibles. **Lecture des scans** : `source_text` conserve le texte lu (PDF ou OCR) ; une date limite n'est gardée que si elle figure dans ce texte (`datesIn`), fenêtre 2020–2031 et pas plus de 400 jours avant la publication ; les avis reconnus à la lecture (attribution, liste restreinte, plan) sont écartés (`noticeKindFromText`). Annonces en images (règle de Kevin : toujours récupérées) : `image_keys` dans `makony-pdfs` (`images/{source}/{id}/n.ext`), galerie sur la carte, PDF assemblé `GET /tenders/:id/images.pdf` (conversion des formats non-JPEG par le binding Images). O'boulot : pièces jointes PDF/images suivies même hébergées ailleurs. Workers Paid non pris : les files de lecture (OCR, navigateur) restent lentes ; Containers (OCR RapidOCR/Tesseract) envisagés après l'abonnement. Classement « Pour toi » : `sort=relevance` (source suivie, échéance proche, fraîcheur, vues 7 j) dans `tenders/list.ts`. **Rapports par email** (30/09/2026) : **nouveaux formats branchés le 30/09/2026** : rapport quotidien `notification/src/report-email.ts` (en-tête de marque, « À traiter en priorité » puis « Nouveaux pour toi », cartes avec résumé de ~3 lignes + « … Voir plus » vers l'AO, 10 avis max) et alerte instantanée Entreprise `alert-email.ts` (une carte, encadré date limite, résumé jusqu'à 700 caractères, bloc « Pourquoi tu reçois cette alerte », objet sans « Appel d'offres : »). Désabonnement en un clic sans connexion : lien signé HMAC (`unsubscribe.ts`, INTERNAL_SECRET) → page `/desabonnement` (confirmation obligatoire, réactivation possible) → `POST /api/notifications/unsubscribe` (gateway → worker notification) ; colonnes `users.digest_enabled` / `users.instant_enabled` (migration 028, db-users), respectées par `daily-digest.ts` et `match.ts` ; en-tête `List-Unsubscribe` ajouté. Les liens des emails viennent des vars `FRONTEND_URL` / `API_URL` du worker notification (à changer avec le vrai domaine). Pas encore fait : raison « Tu suis l'acheteur/la source » (dépend des suivis), bouton Enregistrer dans l'email, interrupteurs dans `/alertes`. **Décision de Kevin : première version = email seulement ; le rapport en PDF (lien « Télécharger en PDF » puis bulletin hebdomadaire Entreprise) est reporté.** Suivre une source ou un acheteur enverra un email regroupé (acheteur : direct ; source : une fois par jour), une notification par AO, interrupteur par suivi ; pas d'email pour Free. Fiches acheteurs : tables `buyers`/`buyer_aliases`/`buyer_follows`/`buyer_contacts` (migration 027, 89 fiches en brouillon `profile_public=0`, regroupement à valider dans `docs/acheteurs.md`), pages publiques pas encore construites. Écran « Mes alertes » `/alertes` (secteurs, régions, heure du rapport ; Pro 3 secteurs + 2 régions). Le rapport quotidien ne couvre plus que les AO arrivés depuis 2 jours, encore ouverts, 40 au plus (`notification/daily-digest.ts`). Badge « source vérifiée » (coche bleue, `VerifiedBadge.tsx`, colonne `sources.verified`, migration 019) : les 4 sources actuelles sont vérifiées ; les futurs comptes de sources créés par des utilisateurs devront l'être avant d'afficher le badge. Logos des sources (`sources.logo_url`, migration 020, fichiers dans `frontend/public/sources/`, initiales colorées en repli). Photo de profil + logo d'entreprise envoyés par les utilisateurs (`/photos`) : bucket R2 `makony-media`, colonnes `users.avatar_key` / `companies.logo_key` (migration 021), `user/src/media.ts` (JPEG/PNG/WebP vérifiés par leurs premiers octets, 500 Ko max, recadrage carré 256 px côté navigateur, lecture publique `GET /api/media/…`). Carte du haut de `/app` : messages d'accueil (`frontend/src/lib/greeting.ts`) : 5 moments de la journée (5-9h, 9-12h, 12-15h, 15-19h, 19-5h), 12 salutations et 12 phrases d'ambiance chacun, variante fixe pour la journée, sans IA ; une échéance proche (≤ 3 jours) remplace la phrase d'ambiance par l'information utile, tuiles cliquables (pour toi / cette semaine / aujourd'hui), filtre `publishedWithin`. Un graphique des 7 derniers jours, un bandeau « Prochaine échéance » et des raccourcis « Tes secteurs » ont été essayés puis retirés à la demande de Kevin (carte trop chargée) : ne pas les remettre sans demande. Les 3 tuiles sont compactes (une ligne). **Carte d'AO** (30/09/2026, `TenderItem.tsx`, pas d'écran de détail : `/ao/:id` ne sert qu'aux liens partagés) : en-tête source + « Ajouté … », titre, « Lancé par : <acheteur> », résumé sur 3 lignes avec « … Voir plus » qui déplie sur place, région/secteur/type, date limite + compte à rebours (`Countdown.tsx`, `lib/countdown.ts` : « 3 j 4 h » puis HH:MM:SS sous 24 h, horloge commune, jusqu'à 23h59 du jour limite), boutons Enregistrer / Télécharger (si PDF) / Partager / Voir l'annonce avec compteurs (seuil 2). Une vue = carte visible à moitié pendant 1,5 s. Événement `open` (clic sur « Voir l'annonce », migration 024). Restent à faire : résumé détaillé en deux niveaux (`summary-prompt.ts` non branché) et système d'avis sur le résumé + tableau réservé à Kevin. Piste non faite : phrase IA « pourquoi cet AO te concerne » sous chaque carte. Reste à faire : notifications par source suivie. Envoi de messages sans route de debug : API Cloudflare Queues (`POST /accounts/{id}/queues/{queue_id}/messages/batch`) avec le token.

### Gotcha Cloudflare multi-compte (a coûté du temps de debug)

La machine de Kevin a DEUX tokens Cloudflare : `CLOUDFLARE_API_TOKEN` (compte personnel,
utilisé par ses 3 autres projets — **ne jamais toucher**) et `CLOUDFLARE_API_TOKEN_MAKONY`
(compte Makony, id `ff46e79027ba725b8f03a77008f4db26`, où vivent toutes les ressources
réelles). **Toujours** invoquer wrangler avec le bon mapping dans la même commande :
```
export CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN_MAKONY" && npx wrangler <cmd>
```
Piège additionnel : wrangler cache le dernier compte résolu dans
`node_modules/.cache/wrangler/wrangler-account.json` (par dossier de worker) — ce cache ne
s'invalide PAS automatiquement en changeant de token. Si une erreur "binding not found" ou
"Authentication error" semble louche, supprimer ce fichier avant de réessayer.

**Autre piège fréquent** : les commandes `wrangler deploy`/`d1 execute` timeout souvent côté
CLI (2 min) alors que l'opération a réellement réussi côté serveur — toujours vérifier par un
appel de lecture réel (curl l'endpoint déployé, `wrangler deployments list`, requête D1
directe) plutôt que de faire confiance au code de sortie du CLI.

## Paiement : ChapChapPay (pas Lengo Pay)

Pivot du 2026-09-24 : Lengo Pay exigeait un RCCM (immatriculation d'entreprise) que PaanaHub
n'a pas encore. **ChapChapPay** (`chapchappay.com/api`) ne l'exige pas et offre un vrai
sandbox (contrairement à Lengo Pay). Auth sortante : header `CCP-Api-Key` seul. Webhook
entrant : header `CCP-HMAC-Signature` = HMAC-SHA256(encryptionPassword, corps BRUT) — vérifier
sur les bytes bruts AVANT tout `JSON.parse`. `order_id` = notre propre `transactionId`.
Idempotent (un webhook `success` ne peut jamais être écrasé). Voir ci-dessous pour le test réel du 29/09/2026 et ses enseignements.

**Test réel de bout en bout réussi le 29/09/2026** (Pro mensuel, Orange Money) : la transaction Makony est passée à
`success`, ChapChapPay a envoyé le webhook (HTTP 200 chez nous, bouton « Webhook · 200 » dans leur tableau de bord),
l'abonnement Pro s'est activé 30 jours et la page `/paiement/retour` a affiché « Paiement confirmé ». Faits appris :
- **Montant minimum : 3 000 GNF** (« Le montant doit être supérieur ou égal à 3 000 GNF », HTTP 400 sinon).
- **Frais ChapChapPay : 260 GNF sur 3 000 GNF** (solde marchand crédité de 2 740) — à comparer à leur grille pour les
  prix réels (79 000 / 159 000 GNF).
- Format réel du webhook : `{order_id, operation_id, amount, description, status:{code,description},
  transaction:{payment_method, payment_method_reference, payer_info, payment_reference, transaction_date}}`
  (`status.code` = `success`…). L'analyse dans `webhook.ts` est correcte.
- Un paiement **échoué** (« solde Orange Money insuffisant ») n'a produit AUCUN webhook : la ligne Makony reste
  `pending` jusqu'à la clôture automatique à 24 h (`failStalePayments`, cron `0 3 * * *`).
- Le tableau de bord affichait « Mode Test » alors que de l'argent réel a circulé (SMS Orange Money, solde marchand
  crédité) : **à clarifier avec ChapChapPay** ce que « test » recouvre exactement pour la clé actuelle.
- KYC : le guide d'ouverture de compte liste « registre de commerce, pièce d'identité du dirigeant, coordonnées
  bancaires » — à confirmer auprès de sales@chapchappay.com pour la Production sans RCCM.
- Webhooks : URL par défaut à renseigner dans la configuration E-Commerce (fait) ; réponse HTTP 200 sous 20 s ;
  les 4xx/5xx ne sont pas retentés ; bouton « Renvoyer le webhook » par opération dans leur tableau de bord.

**Formaliser PaanaHub reste utile en parallèle** (débloquerait Lengo Pay comme option future) :
entreprise individuelle via APIP-Guinée, ~212 500 GNF, contact info@apip.gov.gn.

## Sources de collecte (4 actives sur 5 retenues)

- **ARMP** — vraie API JSON WordPress (`wp-admin/admin-ajax.php?action=wpfd`), la plus fiable.
- **224 Business** — scraping HTML, `data-id` stable pour dédup. Trois types de documents
  coexistent (PDF réel / galerie d'images JPG / texte déjà en clair dans le HTML) —
  `extractor` gère les trois sans passer par `ocr` pour les deux derniers cas.
- **JAO Guinée** — scraping HTML, PDF réel standard.
- **O'boulot** — vraie API REST Supabase (clé "anon" trouvée dans le bundle JS du site,
  légitime — ces clés sont conçues pour être publiques, protégées par RLS côté serveur).
  Agrège aussi le contenu de DigiJob Guinée automatiquement (`source: "digijobguinee"` observé
  dans leurs données).
- **DGCMP — abandonnée définitivement**, protégée par l'anti-bot "sgcaptcha" de SiteGround qui
  cible spécifiquement les IP sortantes de Cloudflare Workers (curl local ≠ comportement réel
  en prod). Code présent mais désactivé (`active=0`). **Ne jamais tenter de contourner un
  CAPTCHA, ligne rouge absolue** — ne retenter que si DGCMP change réellement son système.

Limite Workers Free (50 sous-requêtes/invocation) gérée via `MAX_NEW_ITEMS_PER_RUN = 20` dans
les collecteurs HTML (224 Business, JAO Guinée) — le reste est repris au cycle horaire suivant.

## Tarification (verrouillée)

Quatre forfaits : **Free** (0 GNF, recherche/résumés IA illimités, pas d'alertes réelles),
**Pro** (79 000 GNF/mois, 869 000 GNF/an = 1 mois offert — 3 secteurs + 2 régions suivis,
rapport quotidien groupé par email à l'heure choisie), **Entreprise** (159 000 GNF/mois,
1 749 000 GNF/an — secteurs/régions illimités, alertes email **instantanées** EN PLUS du
rapport quotidien, export CSV, WhatsApp), **Custom** (bandeau "Nous contacter", pas de prix
affiché, pour les gros clients).

**Région "National"** (2026-09-28) : valeur posée par `enrichment` quand un AO couvre toute la
Guinée (`null` = lieu introuvable). Ce n'est PAS une région suivable (absente de
`/tenders/regions`, ne consomme aucun des 2 emplacements de Pro) : un AO `National` correspond
à tout abonné qui suit le secteur (`notification/match.ts`, `daily-digest.ts`) et remonte aussi
quand on filtre sur une région (`tenders/list.ts`, export CSV compris). Pro = 3 secteurs + 2
régions au choix + AO nationaux inclus (pas de région obligatoire, Conakry compris).

Décision produit importante (2026-09-27) : Entreprise cumule les DEUX mécanismes de
notification (instantané + rapport quotidien programmable) — ce n'est pas un remplacement,
c'est un cumul. Voir `workers/notification/src/daily-digest.ts` (couvre Pro ET Entreprise,
`handle-new-tender.ts` (alertes instantanées, Entreprise uniquement).

Un tender ne déclenche une alerte que si secteur ET région matchent tous les deux (pas de
logique OU) — évite le bruit pour qui suivrait Conakry sans restriction de secteur.

## Frontend

Vite + React 19 + TypeScript + React Router + Tailwind v4. Déployé en **Cloudflare Workers
avec assets statiques** (pas Cloudflare Pages — approche unifiée moderne), config dans
`frontend/wrangler.toml`. URL actuelle : `https://frontend.makony.workers.dev` (domaine
personnalisé `makony.paanahub.com` prévu mais pas encore branché — DNS pas fait).

**Design system** : palette reprise du site perso de Kevin (Efficience Globale) — accent lime
`#7CB342`/`#9CCC65`, fond sombre `#1F2A22`/`#16211A`, polices Fraunces (titres) + Source
Sans 3 (texte). Voir `frontend/src/index.css` pour les tokens `@theme`.

**Règle imagerie stricte** : jamais de clichés "pauvreté africaine" (aide humanitaire,
subsistance rurale) — toujours moderne, digne, professionnel/tech. Kevin a explicitement
recadré des prompts d'image sectorielles là-dessus.

**Auth frontend** : flux "un seul champ email, l'app décide" — l'utilisateur tape son email,
`POST /api/auth/check-email` (endpoint dédié, révèle volontairement l'existence du compte,
contrairement à `/login` qui reste générique) détermine si on affiche l'étape connexion ou
création de mot de passe. Plus bouton Google Sign-In (Google Identity Services, script chargé
dans `index.html`, `VITE_GOOGLE_CLIENT_ID` dans `.env`).

**Renouvellement de session** (30/09/2026, `frontend/src/lib/session.ts`) : le cookie d'accès dure 15 min, le cookie de renouvellement 30 jours (rotation à chaque usage) ; avant ce correctif rien n'appelait `/api/auth/refresh`, donc déconnexion au bout de 15 min. Toute requête API en 401 déclenche un renouvellement puis un rejeu (verrou Web Locks partagé entre onglets, car le jeton change à chaque usage). Indice local `makony:session` (localStorage) : la page d'accueil publique affiche « Ouvrir mon espace » et `/inscription` redirige vers `/app` si une session existe ; sans indice, aucune requête pour les visiteurs anonymes. **Limite connue** : frontend et API sont sur deux sous-domaines de `workers.dev` (deux « sites » distincts) → cookies tiers, bloqués par défaut sur Safari/iOS et en navigation privée ; la vraie solution est le domaine `aomakity.com` (site + `api.aomakity.com`), à faire à l'achat du domaine.

**Cookies cross-site** : `SameSite=None` (pas `Lax`) sur les cookies d'auth
(`workers/auth/src/cookies.ts`) — nécessaire car frontend et `api-gateway` sont deux domaines
différents, un cookie `Lax` n'est jamais envoyé sur une requête fetch() cross-site.

**Médias optimisés** (2026-09-28) : toutes les images en WebP redimensionné (~85% de
réduction, 19 Mo → 2,9 Mo au total), `loading="lazy"` sur les images hors-écran,
`fetchPriority="high"` sur les images critiques (Hero, page inscription), cache navigateur
1 an immuable sur les assets hashés via `frontend/public/_headers`.

**Déploiement du frontend** : le `.env` (`VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`) est ignoré par
git et lu au build, sans valeur de repli. Un build sans lui casse l'auth en prod (incident du
2026-09-28, rollback). Toujours vérifier après `npm run build` que `dist/assets/index-*.js`
contient `api-gateway.makony.workers.dev` et `apps.googleusercontent.com` avant `wrangler deploy`.

**Pages légales** (2026-09-28) : `/conditions` et `/mentions-legales` existent (première version, à
faire relire par un juriste). Éditeur = Kevin à titre personnel, ville seulement (Conakry) : PaanaHub
n'apparaît pas. À mettre à jour dès que la structure juridique est immatriculée.

**Pas encore fait** : domaine personnalisé, page dashboard/app après connexion (seule la landing page + inscription
existent), génération d'un vrai logo (juste un wordmark texte "Makony." pour l'instant).

## Notes de test

Pattern établi : pour tester un endpoint sensible en conditions réelles, ajouter une route de
debug temporaire (`/_debug_xxx`), tester, **toujours nettoyer les données de test créées en
base après** (comptes, transactions, etc.), puis retirer la route et redéployer avant de
considérer la tâche terminée.

### Fiches acheteurs (30/09/2026, première tranche déployée)

API `GET /tenders/buyers`, `/tenders/buyers/:slug`, `/buyers/followed`, `POST /buyers/:slug/follow` et `/report` (`workers/tenders/src/buyers.ts`) ; pages `/acheteurs` et `/acheteurs/:slug` (`AcheteursPage.tsx`), « Lancé par : » cliquable quand la fiche est publique. Fiabilité : chaque contact garde sa provenance et sa date (avis d'origine), mention « pas encore vérifiées » tant que `buyers.verified = 0`, seules les adresses de service s'affichent (adresses de personnes et emails gmail/yahoo écartés, comptés dans `withheld`), aucune description inventée, bouton « Signaler une erreur » (table `buyer_reports`, migration 029). 9 fiches publiées sur 89 (`profile_public=1`) ; les autres attendent la validation du regroupement (`docs/acheteurs.md`). Rattachement automatique des nouveaux AO à leur fiche (`extractor/store.ts`, `enrichment/enrich.ts`). Reste : emails de suivi, badge « vérifié » après contrôle manuel sur les sites officiels.

**Logos des acheteurs** (30/09/2026, décision de Kevin) : O'boulot expose `organisation_logo` (logo envoyé par l'organisation elle-même). 34 logos copiés une fois dans `makony-media` (`buyers/<slug>/<hash>.ext`, servis par `GET /api/media/buyers/…`, motif ajouté dans `user/src/media.ts`) et posés dans `buyers.logo_url`. Les 55 autres fiches gardent la pastille à initiales. **Pas automatique** : la collecte n'enregistre pas encore les nouveaux logos (script ponctuel). Les 89 fiches acheteurs sont publiques (CRS vérifié : c'est bien Catholic Relief Services ; « Centre de ressources » venait d'une mauvaise lecture de l'IA).

**Fil unique « Appels d'offres »** (30/09/2026, décision de Kevin, option A) : « Pour toi » et « Tous » fusionnés. Le profil ne filtre plus, il classe : `/tenders?sort=relevance&prefSectors=…&prefRegions=…&prefProcurementTypes=…` met d'abord les AO qui correspondent au profil (région « National » convient à toute région), puis le score habituel ; les autres suivent. Séparateur « Tu as vu tout ce qui correspond à ton profil » au premier AO hors profil (`AppPage.tsx`, seulement en tri automatique et sans recherche). Les filtres manuels restreignent toujours. Tuiles du haut : chiffres calculés sur le profil.

**Notifications dans l'application, étape 1** (30/09/2026, décisions de Kevin) : cloche (bouton en haut à droite, `NotificationsPanel.tsx`) qui ouvre la page Notifications dans la colonne centrale (onglet `notifications` de `AppPage`). Deux types : **rapport du jour** (Pro et Entreprise ; une notification par jour, écrite par `notification/daily-digest.ts` avec les mêmes AO et les secteurs/régions de `/alertes` que l'email ; détail = les AO relus par `GET /tenders?ids=…`) et **annonces d'AOMakity** (tous les forfaits, saisies à la main : `INSERT INTO announcements (id, title, body, link)` dans db-users). Tables `notifications`, `announcements`, `announcement_reads`, `app_reported` (migration 030) ; colonne `users.notif_report_enabled` (interrupteur cloche, écran `/alertes` à venir). API `GET /api/inbox`, `POST /api/inbox/read` et `/read-all` (worker `user`, `notifications.ts`). Historique affiché 30 jours. Pastille de la cloche = non lues + nouveaux AO des sources suivies. **Étape 2 (à faire)** : notification par AO d'une source suivie (Pro et Entreprise), acheteur suivi en instantané (Entreprise seulement, décision de Kevin), interrupteurs email/cloche par suivi dans `/alertes`. Colonne de gauche : Entreprise affiche le logo et le nom de l'entreprise, Free/Pro la photo.

**Notifications, étape 2** (30/09/2026, migrations 031 db-users et 032 db-tenders) : `notification/src/follows.ts`, appelé par `handle-new-tender.ts` pour chaque nouvel AO actif : notification de cloche (`kind='followed'`, une par utilisateur et par AO, index unique) pour les **sources suivies (Pro et Entreprise)** et les **acheteurs suivis (Entreprise seulement)**, en instantané ; la raison (« Tu suis la source/l'acheteur … ») est aussi ajoutée au bloc « Pourquoi tu reçois cette alerte » de l'email instantané Entreprise. **Pas d'email pour les suivis** (seulement la cloche) : à décider. Interrupteurs : `/alertes` (« Comment être prévenu » : rapport email, rapport cloche, alerte instantanée email [Entreprise], suivis dans la cloche ; colonnes `users.digest_enabled`, `notif_report_enabled`, `instant_enabled`, `notif_follows_enabled`) et « Mes suivis » (un interrupteur par source/acheteur : `source_follows.notify`, `buyer_follows.notify`, `GET /tenders/follows`, `POST /tenders/{sources|buyers}/:slug/notify`). Testé de bout en bout sur un AO réel (doublon ignoré, interrupteur respecté), données de test supprimées.

**Pages de l'espace dans la colonne centrale** (30/09/2026, décision de Kevin) : Toutes les sources, Acheteurs, Résultats, Mes alertes et Mon abonnement s'ouvrent dans la 2e colonne de l'accueil, colonne de gauche visible : adresses `/app/sources`, `/app/sources/:slug`, `/app/acheteurs`, `/app/acheteurs/:slug`, `/app/resultats`, `/app/alertes`, `/app/compte` (`AppPage.tsx` : `<Route path="/app/*">` + `<Routes>` imbriquées ; `sectionOf` dans `AppLayout.tsx`). Les pages existantes sont réutilisées telles quelles : le contexte `lib/embedded.tsx` (`EmbeddedProvider`, `Frame`) leur fait sauter en-tête et cadre plein écran. `AppLayout` intercepte les clics sur les liens `/sources…`, `/acheteurs…`, `/resultats`, `/alertes`, `/compte` et `/app…` pour naviguer sans recharger. Anciennes adresses : `/alertes` et `/compte` redirigent toujours vers `/app/…` ; `/sources`, `/acheteurs`, `/resultats` redirigent si une session existe (`InApp` dans `App.tsx`, indice `makony:session`), sinon la page publique seule s'affiche (visiteurs, liens partagés). « Résultats » n'apparaît dans la colonne de gauche que pour Entreprise. Vérifié en navigateur avec un utilisateur simulé (Pro et Entreprise).

**« Mes sources » refait** (30/09/2026, décision de Kevin) : `components/app/MySourcesHero.tsx` = carte d'en-tête comme « Appels d'offres » (titre, « N sources suivies · X nouveaux depuis ta dernière visite », rangée de pastilles des sources suivies avec compteur de nouveaux et filtre par source, tuiles « nouveaux pour toi / se terminent cette semaine / publiés aujourd'hui », filtres) + `SuggestSources` (aucune source suivie : liste des sources avec bouton Suivre). API `/tenders` : `newOnly=1` (seulement les AO nouveaux pour l'utilisateur), `newFirst=1` (nouveaux d'abord), drapeau `is_new` sur chaque AO d'une source suivie ; « nouveau » = `tenders.created_at > COALESCE(source_follows.last_seen_at, source_follows.created_at)`. Les sources ne sont plus marquées vues à l'ouverture de l'onglet mais **en le quittant** (ou à la fermeture de la page, `keepalive`), pour que le séparateur « Déjà vus » et les pastilles restent visibles pendant la visite. `new_count` (pastille de la cloche) applique maintenant les mêmes règles de visibilité que le fil (clôturés et 90 jours). `AppPage.load` ignore les réponses périmées (`loadSeq`).

**« Favoris » refait** (30/09/2026, décision de Kevin) : `components/app/MyFavoritesHero.tsx` (carte d'en-tête « Ta liste de suivi », phrase « N enregistrés · X se terminent cette semaine · Y clôturés », tuiles cliquables enregistrés / cette semaine / clôturés, filtres Secteur-Région-Type dont les choix viennent des favoris eux-mêmes, tri « Clôture proche » [défaut] / « Enregistrés récemment » / « Plus récents ») + `FavoritesEmpty` (explication en 3 étapes et boutons vers le fil et Mes sources). Logique dans `lib/favorites.ts` : toute la liste est chargée (`GET /tenders/favorites`, qui renvoie maintenant `saved_at`) puis filtrée et triée côté navigateur ; les AO ouverts d'abord, les **clôturés restent visibles** après un séparateur « Clôturés » (date limite passée, avis annulé ou attribué). La recherche du haut filtre les favoris. Retirer un favori garde la carte affichée (le marque-page repasse en « Enregistrer » = annulation possible) ; les compteurs se mettent à jour tout de suite, la carte disparaît au prochain chargement. Export CSV des favoris : écarté par Kevin (30/09/2026).

**Rappel d'échéance des favoris** (30/09/2026, migration 033 db-users) : `notification/src/favorite-reminders.ts`, lancé chaque matin par le cron `0 7 * * *` (à côté du rappel J-2 email Entreprise existant, qui lui suit les secteurs et non les favoris). Pour chaque favori encore ouvert (`favorites` de db-tenders) dont la date limite tombe aujourd'hui ou dans les 3 jours, une notification de cloche `kind='fav_reminder'` pour les **Pro et Entreprise**, une seule par utilisateur et par AO (index unique), 10 au plus par utilisateur et par jour ; un AO enregistré à 1 jour de la clôture est rappelé dès le matin suivant. Interrupteur `users.notif_reminders_enabled` (écran `/alertes`, « Rappel d'échéance de mes favoris »). Pas d'email pour ce rappel. Testé sur un vrai favori (doublon ignoré), route de debug retirée (404 vérifié), données de test supprimées.

**Notifications sur l'appareil (Web Push)** (30/09/2026, décision de Kevin, migration 034 db-users) : le navigateur demande la permission sur un geste de l'utilisateur (jamais à l'ouverture) : bandeau « Reçois tes notifications sur cet appareil » dans la page Notifications (`PushPrompt`, refusable, clé localStorage `makony:push-dismissed`) et interrupteur « Notifications sur cet appareil » dans Mes alertes (`DevicePushCard`), tous deux dans `components/app/PushSettings.tsx` ; logique dans `lib/push.ts` (état unsupported / needs-install [iPhone sans écran d'accueil] / denied / off / on ; `syncPush` rattache l'appareil au compte à l'ouverture). `public/sw.js` (service worker : affiche la notification, un clic ouvre `/app`), `public/manifest.webmanifest` + icônes `public/icons/` (installation sur l'écran d'accueil, nécessaire sur iPhone). API (worker `user`, `push.ts`) : `GET /api/push/key`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe` ; table `push_subscriptions` (un abonnement par appareil, `endpoint` unique). Envoi depuis le worker `notification` : `webpush.ts` (chiffrement RFC 8291 aes128gcm + signature VAPID RFC 8292 en Web Crypto, sans dépendance ; validé contre la bibliothèque de référence `http_ece`) et `push.ts` (`pushToUser`, appelé à chaque notification de cloche créée : rapport du jour, source/acheteur suivi, rappel de favori, donc les mêmes interrupteurs s'appliquent ; abonnements expirés 404/410 supprimés ; 5 appareils au plus par utilisateur). **Annonces d'AOMakity** : poussées automatiquement à tous les appareils abonnés au plus tard dans l'heure après leur ajout dans `announcements` (cron horaire, colonne `pushed_at`, annonces de moins de 2 jours, 3 par passage). Clés VAPID : publique en variable `VAPID_PUBLIC_KEY` (workers `user` et `notification`), **privée en secret `VAPID_PRIVATE_JWK` du worker `notification`** (à régénérer et reposer avec `wrangler secret put` si perdue : tous les appareils devraient se réabonner). Les abonnements sont liés à l'adresse du site : le passage à `aomakity.com` obligera à se réabonner. Testé de bout en bout : abonnement réel à Google FCM, message accepté par FCM.

**Clic sur une notification de l'appareil** (30/09/2026) : le message poussé contient l'adresse `/app?notif=<id de la notification>` (annonce avec lien : ce lien). `AppPage` lit `?notif=`, ouvre l'onglet Notifications et `NotificationsPanel` ouvre cette notification (marquée lue) ; identifiant inconnu ou expiré : la liste. Application déjà ouverte : `sw.js` envoie un message `{type:"open", url}` à la fenêtre (pas de rechargement) et `AppPage` navigue. Un doublon ignoré par les index uniques n'est plus renvoyé sur l'appareil (follows, rappels de favoris).

**Accueil mobile allégé** (30/09/2026, demandes de Kevin) : les 3 boutons d'onglets (Appels d'offres / Mes sources / Favoris) entre la barre du haut et la carte d'accueil sont supprimés (la navigation mobile passe par la barre du bas) ; le lien « Mes alertes » / « Activer les alertes » de la carte d'accueil est supprimé (mobile et ordinateur : on y accède par le menu du compte, la colonne de gauche et la cloche) ; « Filtres » et « Trier » sont sur la même ligne (`FilterBar.tsx`, la grille des filtres s'ouvre dessous) ; les tuiles des cartes d'en-tête (Appels d'offres, Mes sources, Favoris) sont compactes sur mobile (nombre au-dessus, libellé court : « cette semaine », « aujourd'hui »).

**Barre du haut améliorée** (30/09/2026, `AppLayout.tsx`, demande de Kevin) : (1) ordinateur : une seule cloche (Notifications, à droite) ; l'icône du centre qui menait à Mes alertes est remplacée par « Acheteurs » ; (2) téléphone : la recherche est une loupe (point lime quand une recherche est en cours) qui ouvre une barre sur toute la largeur (« Annuler » efface la recherche, Entrée la garde) ; (3) téléphone et tablette : la barre du haut se cache en descendant dans le fil et revient en remontant ; (4) barre du bas : Accueil, Sources, Favoris, Notifications (avec pastille), Moi — « Recherche » retiré, et la cloche du haut n'apparaît plus qu'à partir de `lg` (elle doublonnait avec la barre du bas).

**Cartes d'en-tête allégées** (30/09/2026, demande de Kevin) : pièces communes dans `components/app/HeroParts.tsx` (`HERO_SECTION` : fond dégradé d'un seul tenant, sans coupure ; `HeroTiles` : sur téléphone trois pastilles compactes sur une ligne, sur ordinateur trois tuiles avec icône ; `ActiveFilters` : filtres appliqués en pastilles qu'on retire d'un tap, « Tout effacer » dès deux pastilles, remplace la ligne « N résultats · Tout effacer » ; `feedFilterChips`). Utilisées par les cartes Appels d'offres (`AppPage.tsx`), Mes sources (`MySourcesHero.tsx`) et Favoris (`MyFavoritesHero.tsx`, « Filtres » et « Trier » sur la même ligne comme ailleurs). Mes sources : phrase « N sources suivies · X non vus » / « rien de nouveau », tuile « non vus depuis ta dernière visite » (et plus « nouveaux », qui se confondait avec « publiés aujourd'hui »), en-tête aligné.

**Pastilles des cartes d'en-tête sur une seule ligne** (30/09/2026) : `HeroTiles` est une grille de 3 colonnes égales à toutes les largeurs (plus de défilement latéral) ; sous 380 px le chiffre passe au-dessus du libellé. Vérifié à 390, 360 et 320 px.

**Page Notifications enrichie** (30/09/2026, demande de Kevin) : pastilles de filtre (Toutes / Non lues avec compteur / Rapports / Rappels / Suivis / AOMakity, masquées si aucune notification du type), titres de jour (« Aujourd'hui », « Hier », « Plus ancien »), logo de la source ou de l'acheteur sur les notifications de suivi (`data.avatar` écrit par `notification/follows.ts`, les anciennes notifications gardent le pictogramme), étiquette d'urgence sur les rappels (« Aujourd'hui », « Demain », « Dans N jours », calculée à l'affichage depuis `data.deadline`), roue dentée vers Mes alertes. `GET /api/inbox` renvoie `meta: { avatar, deadline }`. Pas fait (proposés, non demandés) : regroupement des suivis d'une même source, rafraîchissement automatique, suppression d'une notification.
**Phrases d'accueil enrichies** (30/09/2026, `lib/greeting.ts`, `urgentSentences`) : quand une échéance est à 3 jours ou moins, 10 à 11 tournures selon le nombre d'échéances de la semaine (une seule ou plusieurs) et la proximité (aujourd'hui / demain / dans 2-3 jours) ; le choix change selon le jour ET le moment de la journée. Grammaire relue sur toutes les variantes.

**« Mes alertes » refait** (30/09/2026, demande de Kevin, `AlertesPage.tsx`) : carte « En résumé » (heure, canaux, secteurs × régions, « environ N appels d'offres par semaine » = AO des 28 derniers jours correspondant au choix ÷ 4, aucun chiffre sous 4 AO ; `estimateWeeklyVolume` dans `lib/api.ts`) ; trois blocs repliables « Quoi » / « Quand et où » / « Mes suivis » avec une ligne de résumé ; les interrupteurs s'appliquent tout de suite (message « Enregistré », renvoient les secteurs/régions/heure **enregistrés**) ; secteurs, régions et heure passent par une barre « Enregistrer / Annuler » collante visible seulement en cas de changement, avec avertissement avant de quitter ; bouton « Utiliser mon profil » (dans les limites du forfait) ; message de limite Pro avec lien Entreprise ; heure : 7h / 8h / 12h / 18h + « Autre » (24 h). **« Envoyer un exemple »** (Pro et Entreprise) : `POST /api/alerts/test` → worker `user` (service binding `NOTIFICATION`) → `notification/src/send-test.ts` : notification de cloche (kind `daily_report`, titre « Exemple : … », cite le dernier AO) + Web Push aux appareils abonnés, **une seule fois par compte** (décision de Kevin : `users.example_sent_at`, migration 035, pris de façon atomique ; le bouton disparaît ensuite, confirmation avant l'envoi qui prévient si les notifications de l'appareil ne sont pas activées). Carte « En résumé » refaite en lignes (Rapport / Secteurs / Régions / Volume).

**Notification de l'appareil alignée sur la cloche** (30/09/2026) : même titre et même texte que la cloche ; rappel de favori avec « · date limite : … » ; notification de suivi avec le logo de la source ou de l'acheteur comme icône (`icon` dans le message Web Push, `logoUrl` dans `notification/src/push.ts`, repli sur l'icône AOMakity ; logos des sources = fichiers du site, ceux des acheteurs = adresses complètes). L'icône est lue par `sw.js` (Android l'affiche, iPhone/certains navigateurs l'ignorent). L'étiquette « Demain / Dans N jours » n'existe pas côté appareil : le titre du rappel la porte déjà (« un de tes favoris expire demain »).

**Diagnostic des AO sans résumé** (30/09/2026, soir) : deux causes distinctes. (1) **Contrôle des dates trop dur** : `summarizeAndClassify` levait une erreur quand le résumé citait une date absente du texte ; or `ai-gateway` met les réponses en cache par prompt, donc les 3 réessais de la file recevaient la même réponse et le message était abandonné (AO de texte normal bloqué, vu sur `src_jaoguinee_7734`). Corrigé : on redemande avec un prompt qui interdit la date fautive (contourne le cache), puis en dernier recours on retire les phrases contenant la date inventée. (2) **PDF scannés** (`src_jaoguinee_7725/7748/…`, scans à couches CCITT + JPEG) : `ocr` doit passer par un navigateur, et Browser Rendering répond « 429 Rate limit exceeded » sur les DEUX comptes (Makony et Efficience Globale) quand plusieurs messages arrivent d'un coup ; la file retente avec attente croissante. Rattrapage : renvoyer `{tenderId, pdfKey}` sur enrichment-queue (API Queues `messages/batch`). Le rendu des scans à couches reste le point faible (Workers Paid ou OCR en conteneur à reconsidérer). Le token Makony n'a pas le droit de lire l'API Observabilité ; pour voir les journaux, utiliser `wrangler tail --format json` (objets JSON multi-lignes).

**OCR dans un conteneur Tesseract** (30/09/2026, **déployé le soir même**) : comparaison faite sur 13 pages difficiles (scans ARMP, affiches 224 Business, annonces bilingues chinois-français) : Tesseract (`fra`) lit plus vite (1-3 s/page) et mieux (accents, espaces) que RapidOCR (mots collés, accents perdus) ; Qwen2.5-VL-3B sur processeur met 4 à 15 min/page sans lire mieux ; prétraitement d'image et modèle `tessdata_best` n'apportent presque rien sur ces scans. Retenu : `workers/ocr/container/` (Dockerfile + `server.py` : PyMuPDF rend les pages, y compris les scans à couches CCITT, Tesseract lit ; lignes de confiance < 60 écartées ; `confidence` = confiance des mots gardés) appelé par `ocr/src/container-client.ts` (classe `OcrContainer` dans `container.ts`, binding `OCR_CONTAINER`, variable `CONTAINER_OCR = "1"`). Dans `process-tender.ts`, le conteneur passe en premier ; si texte < 200 caractères ou confiance < 80 ou erreur, **repli automatique** sur l'ancien chemin (JPEG du PDF, navigateur, DeepSeek). Images d'annonces : conteneur d'abord, DeepSeek page par page si peu sûr. Mesuré en local (0,5 processeur) : 3 à 10 s pour 3 pages, ~230 Mo de mémoire. `instance_type = "standard-1"`, `max_instances = 2`, `sleepAfter = "2m"`. **Déploiement** (Workers Paid pris le 30/09/2026, permission Containers ajoutée au token Makony par Kevin) : application Cloudflare `ocr-ocrcontainer` (2 instances `standard-1`). Premier déploiement fait depuis l'environnement cloud de Claude avec l'image `registry.cloudflare.com/<compte>/ocr-tesseract:v1` (étiquette `latest` refusée par Cloudflare) ; depuis une machine avec Docker, `cd workers/ocr && npx wrangler deploy` reconstruit l'image du Dockerfile du dépôt. Juste après le premier déploiement, l'application reste quelques minutes en `provisioning` (« no container instance … try again later »), puis `ready`. Constaté : les scans bloqués (Chalco, Expertise France, CRS) sont passés en quelques secondes, 11 → 4 AO actifs sans résumé en ~5 minutes ; occasionnellement HTTP 500 du conteneur (repli sur l'ancien chemin). Dans l'environnement cloud de Claude, `docker build` exige un Dockerfile adapté (apt en HTTPS via le proxy + son certificat) ; l'image se pousse avec `wrangler containers push`.

**HTTP 500 du conteneur OCR élucidé** (30/09/2026) : `src_armp_30007` (« PPM HASIGUI 2025 ACTUALISE », plan de passation déjà écarté) est un classeur Excel `.xls` publié par l'ARMP sous une URL de téléchargement `.xls`, stocké comme `.pdf` dans R2 : PyMuPDF (« Failed to open stream ») et le navigateur (« Invalid PDF structure ») ne peuvent pas le lire. `ocr/process-tender.ts` ignore désormais sans erreur tout fichier dont les 1024 premiers octets ne contiennent pas `%PDF-`. Piste non faite : lire les classeurs `.xls`/`.xlsx` dans le conteneur (xlrd/openpyxl) pour exploiter les plans de passation Excel. Les journaux du worker `ocr` indiquent maintenant l'identifiant de l'AO, la taille et le message d'erreur du conteneur. Mesure de la file : `GET /accounts/{id}/queues/{queue_id}/metrics` donne `backlog_count`.

**Carte sans résumé et limite de collecte** (30/09/2026) : une carte d'AO qui a un document (PDF ou images) mais pas encore de résumé affiche « Résumé en préparation. Tu peux déjà consulter le document. » (`TenderItem.tsx`) ; sans document, rien de plus. `MAX_NEW_ITEMS_PER_RUN` passe de 20 à **100** dans `collector/src/sources/jaoguinee.ts` et `224business.ts` (Workers Paid : 10 000 sous-requêtes par invocation, environ 4 par AO ; le plafond sert désormais à rester poli envers les sites sources et à éviter un pic d'appels IA). Le quota gratuit de 10 000 neurones/jour reste le vrai goulot si beaucoup d'AO arrivent d'un coup.

**Libellés des tuiles de la carte d'accueil** (30/09/2026, demande de Kevin) : « cette semaine » → « 7 jours » (texte long : « se terminent dans 7 jours », car on compte les 7 prochains jours, pas la semaine du calendrier) et « aujourd'hui » → « nouveaux » (texte long inchangé : « nouveaux aujourd'hui »), pour ne plus confondre avec « dont une aujourd'hui » de la phrase d'accueil, qui parle d'une échéance. Chiffres vérifiés dans la base (15 / 5 / 0 pour le profil de Kevin). Les tuiles de « Mes sources » et « Favoris » ne sont pas changées.

**Messages d'accueil de « Mes sources » et « Favoris »** (30/09/2026, demande de Kevin) : `frontend/src/lib/greeting-cards.ts`, sur le modèle de l'accueil (`greeting.ts`) : salutation en gras identique à celle de l'accueil (mêmes listes et même graine : date + prénom), petit titre de section au-dessus (« Mes sources », « Favoris »), phrase propre à la carte, choisie d'après la date, le moment de la journée et la situation ; l'information utile passe avant l'ambiance. **Mes sources** : aucune source suivie (10 variantes) ; nouveautés (12, avec une fin « … se terminent dans les 7 jours » s'il y en a) ; rien de nouveau mais des échéances (8) ; calme (10 + 2 par moment de la journée). **Favoris** : liste vide (10) ; échéance dans ≤ 3 jours (8 communes + 3 si aujourd'hui / 2 si demain / 2 sinon) ; échéance plus lointaine dans les 7 jours (8) ; seulement des clôturés (8) ; calme (10 + 2 par moment). Accords singulier/pluriel relus sur toutes les variantes (script esbuild + `node -e`, voir l'historique). Les tuiles « cette semaine » de ces deux cartes deviennent « 7 jours » (texte long « se terminent dans 7 jours »). Non changé : la tuile « aujourd'hui » de Mes sources. Les phrases d'échéance de l'accueil disent aussi « dans les 7 jours » (alignées ensuite, même jour).

**DGCMP, contact et identification** (30/09/2026) : test refait depuis un worker Cloudflare : l'API REST `/wp-json/wp/v2/posts` et `robots.txt` renvoient la page `sg-captcha: challenge` (HTTP 202), comme le reste du site ; elle répond en revanche depuis la connexion de Kevin (adresse non « centre de données »). Décision : pas de contournement (ni autre IP, ni proxy résidentiel). Voie retenue : demander l'accès à la DGCMP (brouillon dans `docs/message-dgcmp.md`, adresse `contact@dgcmp.gov.gn` **non confirmée**, à vérifier sur leur site avant envoi). Si accord : liste d'autorisation avec adresse fixe (petit relais, à étudier) ou flux. Le contenu des avis DGCMP est en images JPEG (pages scannées) : le conteneur Tesseract saurait les lire. `workers/collector/src/crawler.ts` : User-Agent `AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)` (l'ancienne valeur citait `makony.paanahub.com`, domaine non branché et nom à ne pas exposer) ; à passer sur `aomakity.com` à l'achat du domaine.

**Source J360 (30/09/2026, décision de Kevin, contraire à l'avis de Claude)** : `src_j360` (migration 036, `active = 1`, `verified = 0`, pas de coche). J360 (OctopusMind, Nantes) est un **agrégateur commercial** ; ses conditions (`/cguv/`) interdisent aux abonnés la consultation par logiciel automatisé et réservent les données à leur usage professionnel ; il vend une API (option payante) et des formules sur mesure. Garde-fous retenus : page **Guinée seulement** (`/appels-d-offres/afrique/guinee/`, ~175 avis en cours le 30/09/2026), 3 pages de liste et **25 fiches au plus par passage**, 1,5 s entre deux requêtes, User-Agent AOMakity, `robots.txt` respecté (nous ne sommes dans aucune règle nommée), **uniquement les champs visibles sans compte** (titre, lieu, date limite, date de mise en ligne) : jamais l'acheteur (« réservé aux abonnés », même si le JSON-LD contient un vendeur) ni les documents. Offres d'emploi (« Offre(s) d'emploi… ») écartées ; doublons avec les autres sources (titre normalisé identique ou inclus) écartés (`parse/j360.ts`, `alreadyElsewhere`). Chaque carte renvoie vers la fiche J360. Code : `collector/src/sources/j360.ts`, `extractor/src/parse/j360.ts`. **À désactiver immédiatement (`UPDATE sources SET active = 0 WHERE id = 'src_j360'`) si J360 le demande** ; la voie propre reste l'API/licence ou un partenariat (message à écrire à `contact@j360.info`, adresse vue dans leurs données, non confirmée). Risque juridique (droit des bases de données, conditions d'utilisation) non évalué par un juriste.

**J360 désactivée (01/10/2026)** : premier passage réel du collecteur = 0 avis. Depuis un worker Cloudflare, `j360.info` répond la page anti-robot **Anubis** (« Making sure you're not a bot! »), comme DGCMP avec sgcaptcha ; le test depuis le bac à sable (HTTP 200) était trompeur. Aucun contournement (ligne rouge). `src_j360` : `active = 0`, `profile_public = 0` (migration 037). Voie propre : API/licence ou partenariat avec J360. Leçon : toujours tester une nouvelle source **depuis un worker**, jamais depuis une autre machine.

**Source Telemo, tranche 1 : plans de passation (01/10/2026, décision de Kevin)** : Telemo (`telemo.gov.gn`) est la plateforme officielle de l'État guinéen pour les marchés publics (lancée le 14/11/2025 avec le Rwanda ; logiciel de type RONEPS). Pages publiques, sans compte ni filtre anti-robot (testé depuis un worker). `src_telemo` (migration 038, `verified = 1`, fiche publique). `collector/src/sources/telemo.ts` + `telemo-plan.ts` (lecture pure, testée sur les 62 plans réels) : liste des plans (`/eb/bpp/selectPageProcurementPlan.do`, 62 autorités, année 2026), détail par POST (`/eb/bpp/selectProcurementPlanDtl.do`, `fiscYr` + `peCd`), `postForm` ajouté à `crawler.ts`. **Un passage par jour** (le cron horaire saute s'il y a moins de 20 h depuis `last_success_at`), 1,2 s entre requêtes. Résultat : **3 602 marchés prévus** dans `planned_procurements` (colonnes ajoutées : `source_id`, `external_ref` [ex. `P000022/2026/015ANRU`], `method`, `deadline_at`, `award_at`, `sign_at`, `start_at`, `buyer_id`, `source_url` ; index unique `(source_id, external_ref)` → mise à jour à chaque passage). Ce sont des **dates prévues** : 115 ont une date limite de dépôt à partir du 01/10/2026, 3 487 sont déjà passées. `GET /tenders/planned` masque donc par défaut les dates dépassées (152 visibles avec l'ARMP), `includePast=1` les remontre (case à cocher sur `/a-venir`), tri : prochaines échéances d'abord. Secteur déduit de l'intitulé par mots-clés (`guessSector`, pas d'IA ; 618 sur 3 602 sans secteur). Acheteurs : alias existant réutilisé (10 autorités), sinon **fiche brouillon** `profile_public = 0` (52 créées, à valider par Kevin avec les autres) ; le lien « Organisme » n'est cliquable que si la fiche est publique. Beaucoup de lignes sont des lignes budgétaires (« Frais de formation », « Frais de nettoyage ») plus que de vrais appels d'offres. **Pas encore fait** : collecteur des vrais avis (`/eb/bav/selectListAdvertisingListForGU.do`, 1 seul avis le 01/10/2026, fiche par POST `selectAdvertisingDtlInfo.do`, PDF du DAO par `/eb/common/fileIdDownload.do?fileId=…`), onglet « Année précédente » des plans, attributions (page vide), alerte « marché prévu qui te concerne », rapprochement plan ↔ avis réel par le titre (références de formats différents). Le DAO (167 pages) ne contient aucun lien vers d'autres acheteurs/AO ; seul contact : une adresse gmail personnelle (écartée par nos règles).

**Idée notée : chatbot « Pose une question sur cet AO » (01/10/2026, décision de Kevin : à développer plus tard, après le site et le domaine)** : recherche par sens (RAG) avec **Vectorize** (menu AI de Cloudflare, inclus dans le plan Workers Paid : 10 M de dimensions stockées et 50 M interrogées par mois ; ~0,3 M pour nos ~400 AO) et un petit modèle. Principe : à l'arrivée d'un AO, créer ses vecteurs une seule fois (résumé + extraits du PDF, modèle d'embedding Workers AI) ; à chaque question, retrouver les 3 à 5 passages les plus proches et n'envoyer que ceux-ci au modèle, qui répond en les citant. Vectorize économise la **lecture** (moins de neurones par question), pas la **réponse**. Tarifs vérifiés dans la doc Cloudflare le 01/10/2026 : Workers AI 10 000 neurones/jour gratuits puis 0,011 $ par 1 000 neurones ; agents (SDK libre) = Durable Objects, 1 M requêtes + 400 000 GB-s/mois inclus puis 0,15 $/M requêtes et 12,50 $/M GB-s (utiliser l'API d'**hibernation** des WebSockets, sinon la connexion garde l'agent éveillé et facturé). **Garde-fous prévus** : réservé à Entreprise, plafond de questions par abonné et par jour (par ex. 20), cache des questions fréquentes sur un même AO, repli sur DeepSeek via `ai-gateway`, passage de Workers AI en paiement à l'usage (le quota gratuit est déjà le goulot), **mesurer le coût réel en neurones d'une question avant d'ouvrir à tous**. Alternative clé en main : « Recherche IA » (AI Search, bêta). Autres usages possibles de Vectorize : « AO similaires », vrai classement « Pour toi » par le sens, dédoublonnage entre sources (aujourd'hui par mots dans `extractor/src/parse/wp-post.ts` et `j360.ts`), rapprochement plan Telemo ↔ avis réel. Le pipeline de collecte et d'alertes reste déterministe : ne pas y mettre d'agent IA.

**Cloudflare Email Service (01/10/2026, vérifié dans la doc)** : envoi (Email Sending, bêta publique depuis avril 2026) et réception (Email Routing) exigent un **domaine sur le DNS Cloudflare**. Envoi vers n'importe qui : plan Workers Paid, 3 000 emails/mois inclus puis 0,35 $ par 1 000 ; vers des adresses vérifiées du compte : gratuit. Réception : gratuite et illimitée (redirection `contact@aomakity.com` vers Gmail). Quota quotidien conservateur pour un compte neuf. À faire à l'achat de `aomakity.com` : onboarder le domaine, passer l'envoi de Brevo à Cloudflare (adresses `notifications@`/`contact@aomakity.com`), mettre Email Routing pour les réponses. Brevo (gratuit, 300/jour) reste suffisant d'ici là.

**Liste des améliorations** (01/10/2026) : `docs/ameliorations.md` rassemble les idées notées et non urgentes (Secrets Store de Cloudflare, domaine et emails, chatbot, sources à revoir). L'y ajouter à chaque nouvelle idée.

**Lecture complète des documents et date limite (01/10/2026, demande de Kevin : « nos limites de calcul sont levées »)** : cas déclencheur `src_jaoguinee_7755` (TDR de 9 pages, « Date limite de dépôt des offres : 07/10/2026 » à la dernière ligne de la page 9) affiché « Sans date limite » parce que l'OCR s'arrêtait à **3 pages** (`MAX_PAGES = 3`, choix du 29/09 dicté par le plan Workers Free). Corrections déployées : (1) **conteneur OCR v2** (`workers/ocr/container/server.py`, image `ocr-tesseract:v2`) : lit **toutes les pages** (80 au plus), la **couche de texte native** de chaque page directement (instantané, confiance 100) et Tesseract seulement sur les pages sans texte ; ordre 1-3, puis 3 dernières, puis milieu ; budget de 170 s (pages non lues listées dans `skipped`). Mesuré : TDR de 9 pages en 0,1 s, scan de 13 pages en 16 s. (2) `ocr/process-tender.ts` : plus de limite de 3 pages (secours JPEG/navigateur : 15 pages, annonces en images : 20) ; le texte envoyé sur la file est réduit à 60 000 caractères (limite des messages : 128 Ko). (3) **`focusText`** (`enrichment/src/text-focus.ts`, copie dans `ocr/src/`) remplace `slice(0, 15000)` pour le résumé et l'extraction de date : début 60 % + fin 20 % + lignes de date limite du milieu. (4) **`findDeadlineInText`** (`enrichment/src/deadline-regex.ts`) : recherche déterministe d'une date précédée d'une formule de dépôt (« date limite de dépôt/soumission », « au plus tard », « avant le »...) ET d'un objet (offres, candidatures, dossiers...), sans mot de livraison/ouverture/validité/commencement/inscription plus près, et sans titre numéroté entre les deux ; **une seule date candidate = retenue** (plusieurs = ambigu, on laisse l'IA). Elle passe **avant** la date proposée par l'IA ; la date doit toujours figurer dans le texte (`plausibleDeadline`). (5) `ai-gateway/extract-pdf.ts` : plafond de 60 000 → 400 000 caractères ; `source_text` conserve jusqu'à 100 000 caractères (avant 30 000). (6) Message `deadlineOnly` refait : relit le PDF en entier (texte natif, sinon OCR complet) et renvoie la date + met à jour `source_text` ; **rattrapage lancé le 01/10/2026 sur 34 AO sans date : 46 → 30 AO actifs sans date** (3 dates posées à la main : 7755 → 07/10, 7752 → 31/10, 7734 → 16/11) ; les 21 restants relus n'ont aucune formule de date limite dans leur texte (shortlists, plans, avis sans date). Le « 6 octobre 2026 » de `src_letravail224_2395` est une date d'inscription à une réunion d'information, **pas** une date limite d'offres (correctement écartée). **Plafonds volontairement gardés** : politesse envers les sites sources (pauses, plafond par passage), `MAX_PROMPT_LENGTH` 20 000 caractères d'`ai-gateway` (garde-fou de coût IA), 30 lignes par plan de passation dans `notice.ts` (limite de la sortie du modèle, pas de Cloudflare), `ocr-render-ef` (compte Efficience Globale resté en plan Free, 5 pages). Le quota Workers AI (10 000 neurones/jour) n'est PAS levé par le plan payant. Pour reconstruire l'image du conteneur dans l'environnement cloud sans Docker Hub (limite de débit 429) : `FROM ocr-tesseract:v1` + `COPY server.py`, puis `wrangler containers push` et déploiement avec une copie de `wrangler.toml` dont `image` pointe vers `registry.cloudflare.com/<compte>/ocr-tesseract:v2`.

**Dates limites : deuxième passe (01/10/2026, suite de la demande de Kevin « les workers doivent mettre toutes leurs ressources »)** : 46 → **20 AO actifs sans date limite** (sur 343). (1) **224 Business affiche sa propre date de clôture** (« 📅 Clôture le <strong>1 juin 2026</strong> » et ligne `recap-key` « Clôture » de la fiche) : lue par `extractor/src/parse/224business.ts` (`extractClosingDate`, déployé), 11 AO remplis par rattrapage. **Mais cette date n'est pas fiable** (sur 29 AO qui avaient déjà une date issue du document, 12 divergeaient : parfois c'est la date des questions ou de l'ouverture des plis, ex. 12847, 12980, 12676) : dans `enrichment/enrich.ts`, pour `src_224business_*` la date lue dans le document **passe avant** celle de la page (`COALESCE(?, deadline_at)`), qui ne sert que de repli ; pour O'boulot l'officielle reste prioritaire. Deux corrections manuelles (12878 → 14/08, 12777 → 26/06 : la date de l'IA ne figurait nulle part dans l'annonce). (2) **Les `<br>` dans le texte** (tableaux lus en Markdown : « Mercredi 29<br>octobre 2025 ») cassaient la reconnaissance des dates : remplacés par une espace dans `datesIn` et `deadline-regex.ts`. (3) **Les 20 restants n'ont vraiment pas de date dans le document** : vérifié page par page (ex. `src_armp_29662`, lettre d'invitation : « date limite de dépôt des offres comme spécifié au point 19.1 des IC et au DPAO » ; le DPAO, qui porte la date, est un autre fichier non collecté), shortlists, plans, avis de dépôt sans échéance, dates de validité d'attestations fiscales (`src_jaoguinee_7697`). Piste non faite : pour les lettres d'invitation ARMP, suivre le renvoi vers le DPAO (autre fichier de la même page). `src_armp_29983` : 29/10/2025 posée à la main (tableau « JOURS ET HEURES »).

**Conteneur : lecture des plans de passation Excel/PDF, sans IA (01/10/2026, demande de Kevin « rentabiliser Containers »)** : constat : sur les 9 « PDF » de plans de passation de l'ARMP, **6 sont des classeurs .xlsx et 2 des .xls** déguisés en PDF ; l'IA n'en lisait qu'une partie (37 lignes au total, 30 au plus par plan). Le conteneur (image `ocr-tesseract:v3`, `workers/ocr/container/plan_rows.py`, route `POST /plan-rows`) lit le modèle standard de la DGCMP (feuilles Fournitures / Travaux / Prestations intellectuelles / Cotation ; en-tête « Numéro | Intitulé du projet/marché | Montant budget GNF | Méthodes de passation | ... | Date limite dépôt offres » ; lignes « Prévisions » puis « Réalisations ») avec `openpyxl` / `xlrd`, et les tableaux des vrais PDF avec `PyMuPDF.find_tables()`. Il renvoie autorité, exercice et toutes les lignes (objet, méthode, date limite prévue, catégorie → type, montant quand il est numérique). Chemin : `enrichment/notice.ts` (plans, message `noticeOnly`) → binding de service `OCR` → `ocr/src/index.ts` (route interne `/plan-rows`, secret `INTERNAL_SECRET`) → conteneur → `planned_procurements` (`source_id='src_armp'`, `external_ref='<AO>:<n>'`, `deadline_at` prévue, secteur par mots-clés `plan-sector.ts`, fiche acheteur si l'alias existe). Si le conteneur ne lit rien, l'ancien chemin par l'IA reste le repli. **Résultat : 37 → 291 lignes sur 9 plans** (les 2 .xls n'avaient jamais été lus). Ce sont surtout des plans 2024-2025, donc des dates passées : masquées par défaut sur `/a-venir`. Les futurs plans 2026 de l'ARMP, au même modèle, seront lus en entier. Limites connues : montants rarement renseignés au format numérique (3 sur 291), lignes de sous-lots sans numéro ni méthode ignorées, PDF à tableaux plus bruités (cellules coupées sur plusieurs lignes). **Piège de déploiement** : après un `wrangler deploy` avec une nouvelle image, l'instance déjà éveillée du conteneur peut continuer à servir l'ancienne version (404 sur la nouvelle route) jusqu'à ce qu'elle se rendorme ; une requête de test (route de debug temporaire, retirée ensuite) a suffi à la remplacer. **Embeddings sur processeur (point 3, validé mais non branché)** : `fastembed` + `paraphrase-multilingual-MiniLM-L12-v2` (384 dimensions) tourne à ~36 titres/s sur processeur ; recherches par le sens correctes sur nos titres d'AO (ordinateurs 0,83, véhicules, consultants). Prêt à servir pour Vectorize (« AO similaires », chatbot) sans consommer de neurones ; il suffira d'ajouter une route `/embed` au conteneur (modèle cuit dans l'image) quand une fonction l'utilisera.

**AO similaires (01/10/2026, décision de Kevin, déployé)** : bouton « AO similaires » sous chaque carte (`TenderItem.tsx`, chargé au clic, 3 propositions au plus, message si rien d'assez proche). Chaîne : `enrichment/src/embed.ts` (texte = titre + secteur + type + 400 premiers caractères du résumé) → service `OCR` `POST /embed` → conteneur (`server.py` `/embed`, **fastembed + paraphrase-multilingual-MiniLM-L12-v2**, 384 dimensions normalisées, modèle cuit dans l'image `ocr-tesseract:v4`) → table `tender_embeddings` (db-tenders, migration 040, vecteur Float32 en base64, hash du texte pour ne pas recalculer). Appelé après chaque résumé (échec sans conséquence) et par le message `embedOnly` pour le rattrapage (341 AO faits). Lecture : `GET /tenders/:id/similar` (`tenders/src/similar.ts`) compare avec les AO visibles par produit scalaire, seuil 0,6. **Vectorize non utilisé** : le jeton Makony n'a pas la permission (erreur 10000) ; ~340 vecteurs se comparent en quelques ms dans le worker, à reconsidérer au-delà de quelques milliers d'AO. Piège confirmé : après `wrangler deploy` avec une nouvelle image, l'instance du conteneur reste sur l'ancienne (404 sur la nouvelle route) même après plusieurs minutes ; il a fallu un `destroy()` temporaire (route `/_restart` ajoutée puis retirée).

**Conteneur : coût et mise à jour (01/10/2026, réponse de l'agent Cloudflare)** : tarifs (Workers Paid) : CPU 0,000020 $/vCPU-s **sur l'usage actif réel** (375 vCPU-min incluses), mémoire 0,0000025 $/GiB-s et disque 0,00000007 $/Go-s **sur les ressources réservées pendant que l'instance est éveillée**, `sleepAfter` compris (25 GiB-h et 200 Go-h incluses) ; une instance endormie ne coûte rien, `max_instances` n'est qu'un plafond. Estimation pour ~30 min d'activité/jour : `standard-1` ≈ 0,35 $/mois, `standard-2` ≈ 1,05 $/mois (hypothèse CPU à 80 %, non mesurée chez nous). Décision : rester sur `standard-1` tant que les files ne s'accumulent pas. **Mise à jour d'image sans `destroy()`** : `npx wrangler deploy --containers-rollout immediate` (le rollout par défaut est graduel et l'ancienne instance répond jusqu'à son remplacement) ; non encore essayé chez nous. Consommation : tableau de bord, Containers → application → Metrics, et Observability → Usage.
