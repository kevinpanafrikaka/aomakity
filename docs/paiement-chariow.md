# Paiement par Chariow (mise en place, 09/12/2026)

## Comment ça marche
1. `/abonnement` → `POST /api/payment/initiate` → `payment` crée une ligne `transactions` (`provider = 'chariow'`,
   `pending`) puis appelle `POST https://api.chariow.com/v1/checkout` avec le produit du forfait, l'email, le nom,
   le numéro (mobile guinéen) et `custom_metadata.transaction_id`. Chariow renvoie l'identifiant de vente (`sal_…`,
   gardé dans `provider_ref`) et la page de paiement où le client est redirigé.
2. Le client paie (Mobile Money) puis revient sur `/paiement/retour?transactionId=…`, qui interroge `/status`.
3. Chariow envoie un **Pulse** (webhook) `successful.sale` à `https://payment.makony.workers.dev/webhooks/chariow`.
   `chariow.ts` vérifie la signature HMAC sur le corps brut, puis **relit la vente** chez Chariow (`GET /v1/sales/:id`)
   et n'active que si elle est `completed`/`settled` et porte sur le bon produit.
4. **Filet de sécurité** : toutes les 15 minutes, le cron relit chez Chariow les paiements encore `pending`
   (5 min à 72 h). Un webhook perdu = client activé au plus tard 15 minutes après. Au-delà de 72 h : `failed`.
5. Le webhook répond 200 à tout Pulse bien signé, même si notre traitement échoue (le cron reprendra), car Chariow
   désactive le Pulse après 5 échecs. Seule une signature invalide reçoit 401.

Le **prix** est celui du produit Chariow ; `plans.ts` ne sert plus qu'à l'affichage de la page des forfaits et à
ChapChapPay. Les deux doivent rester identiques (sinon le client voit un prix et en paie un autre).

## À faire par Kevin (tableau de bord Chariow)
1. Créer 4 produits (type « licence » ou « téléchargeable » : l'API de paiement refuse « service » et « coaching »),
   prix unique (pas « prix libre ») : Pro mensuel, Pro annuel, Entreprise mensuel, Entreprise annuel. Vérifier que la
   devise peut être le GNF et que Orange Money / MTN Guinée sont proposés. Le produit doit pouvoir être acheté
   **plusieurs fois** par la même personne (sinon Chariow répond « already_purchased » au renouvellement).
2. Copier l'identifiant public de chaque produit dans `workers/payment/wrangler.toml` (`CHARIOW_PRODUCT_…`).
3. Créer une clé API avec les droits `checkout.write` et `sales.read`.
4. Créer un Pulse vers `https://payment.makony.workers.dev/webhooks/chariow` avec les événements `successful.sale`,
   `failed.sale`, `abandoned.sale`. Chariow affiche un secret `whsec_…`.
5. Poser les deux secrets **sans les écrire dans une conversation** (le terminal les demande en masqué) :
   ```
   cd workers/payment
   export CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN_MAKONY"
   npx wrangler secret put CHARIOW_API_KEY
   npx wrangler secret put CHARIOW_WEBHOOK_SECRET
   ```
6. Appliquer la migration `082-chariow.sql` sur `db-payments`, déployer, faire un paiement réel de petit montant,
   puis passer `PAYMENT_PROVIDER = "chariow"`.

## Inconnues (doc Chariow muette, à vérifier au premier paiement réel)
- Forme exacte du montant dans la réponse de `/checkout` et de `/sales/:id` (code tolérant : nombre ou
  `{value, currency}`), et présence de `product.id` dans la vente (le contrôle du produit est sauté s'il manque).
- Pas de mode test documenté : le premier essai se fait en argent réel.
