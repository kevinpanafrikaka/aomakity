# Reprise du projet (état au 28/12/2026)

À lire avec `CLAUDE.md` (architecture, décisions, pièges). Lancement prévu le **12 janvier 2027**, gel du code le **4 janvier**.

## Où on en est
- Points AOM en ligne : solde, 4 packs Chariow publiés, forfaits et réabonnement. **Reste un achat réel de 6 AOM** (60 000 GNF) à contrôler dans `aom_orders`, `aom_accounts`, `aom_ledger` (db-payments), plus le reçu par email.
- Inscription refaite, en cours de test par Kevin. Supprimer ensuite les comptes de test, avec son accord.
- Interface émetteur, tranche 1 : PR n° 64 (accueil, Publications, « Publier un AO »). Migration 096 déjà appliquée en production.

## À faire, dans l'ordre
1. **Dépôt des candidatures** : tranche 1 dans la PR « Dépôt des candidatures » (dépôt, accusé, remplacement, retrait, dossiers fermés jusqu'à la date limite, liste et pièces pour l'émetteur après). Avant la fusion : appliquer la migration 097 sur db-issuer (fait le 30/12). Aucun secret à poser : les notifications passent par la file `notification-queue`. Reste : notation par l'émetteur et onglet Résultat, délais de conservation puis suppression.
2. À la publication, transmettre au fil l'image, les pièces et les exigences (aujourd'hui gardés dans `db-issuer` seulement).
3. Admin : pouvoir retirer une image inadaptée.
4. Tester une vraie publication de bout en bout, puis passer `PUBLISH_OPEN` à `"1"` (worker `issuer`). **Pas avant que le dépôt fonctionne.**
5. Juste après le lancement : note proposée par l'IA.

## Règles des candidatures déjà décidées
- Dépôt uniquement sur AOMakity ; il faut un compte payant et une entreprise vérifiée (site web + code reçu sur une adresse du même domaine).
- Un emplacement par pièce demandée, PDF avec taille maximale ; envoi impossible s'il manque une pièce obligatoire ; accusé de réception horodaté ; remplacement possible jusqu'à la date limite.
- **Dossiers fermés jusqu'à la date limite, pour tous les AO, sans option** (décision de Kevin, 28/12/2026). Avant : l'émetteur voit seulement le nombre de dossiers, sans les noms ; le candidat peut remplacer ou retirer le sien. À l'heure limite : tout s'ouvre en même temps et l'émetteur est prévenu. Date reportée : les dossiers restent fermés jusqu'à la nouvelle.
- Le blocage se fait **côté serveur** (worker `issuer` : refuser la liste et les fichiers avant la date limite), pas seulement à l'écran. Ne pas promettre un chiffrement qui n'existe pas.
- Au lancement, l'émetteur note à la main. Ensuite, l'IA dit pour chaque exigence « respectée / non respectée / à vérifier », avec l'extrait et la page, puis propose un classement modifiable, seulement après la date limite.
- Après la date limite : 60 jours de traitement, prolongeables une fois de 30 jours ; puis lecture seule et export jusqu'à 1 an après la date limite ; puis suppression des dossiers.
- Le candidat voit sa note seulement si l'émetteur le choisit. Un émetteur ne postule pas à ses propres AO.

## En attente de Kevin
- Les AOM expirent-ils ? Aujourd'hui, non.

## Méthode de travail
- Appliquer une migration, avec l'accord de Kevin, **avant** de lui dire qu'une PR est prête : il fusionne vite.
- Fusion sur `master` : Cloudflare met en ligne `frontend`, `site` et `admin` ; GitHub Actions met en ligne `workers/*` (`docs/deploiement-site.md`).
- Croix rouges « Workers Builds: site » et « admin » sur une PR : ce sont les aperçus Cloudflare. À vérifier dans leur journal en cas de doute ; le contrôle du code est « Site et workers (types + build) ».
- Textes pour des professionnels : une phrase au plus par carte, icône et titre sur la même ligne, vrai logo, montant suivi de la pièce AOM sans le mot « AOM ».
- Aucun secret dans le dépôt : ils sont dans Cloudflare et GitHub.
