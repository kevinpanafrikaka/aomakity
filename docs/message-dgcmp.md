# Message à envoyer à la DGCMP (brouillon du 30/09/2026)

À envoyer **après avoir vérifié l'adresse sur leur site** (l'adresse `contact@dgcmp.gov.gn` vient d'une recherche en ligne, pas d'une page confirmée). Compléter les champs entre crochets. Ne pas mentionner PaanaHub (règle du projet).

---

**Objet : Demande d'accès aux avis d'appels d'offres publiés sur dgcmp.gov.gn (service de veille AOMakity)**

Madame, Monsieur,

Je m'appelle Kevin [NOM], fondateur d'AOMakity, un service de veille qui aide les entreprises guinéennes à repérer les appels d'offres qui les concernent. Nous rassemblons dans un seul endroit les avis publiés par des sources officielles (ARMP, JAO Guinée, entre autres), nous en faisons un court résumé et nous prévenons les entreprises abonnées quand un avis correspond à leur secteur et à leur région.

Nous aimerions pouvoir relayer les avis publiés sur dgcmp.gov.gn. Nous avons constaté que le site protège ses pages par une vérification anti-robot. Nous la respectons et nous ne cherchons pas à la contourner : c'est pourquoi nous vous écrivons.

**Ce que nous proposons**
- Nous ne reprenons que des avis déjà publics, sans les modifier.
- Chaque avis renvoie vers votre site comme source d'origine (lien direct vers la page de l'avis), avec le nom de la DGCMP.
- Notre volume est très faible : quelques requêtes par heure, à heures régulières, sans téléchargement en masse.
- Nos requêtes s'identifient clairement (« AOMakity », avec une adresse de contact).
- Nous respectons vos consignes (fichier robots.txt, limites de fréquence que vous nous indiquerez).

**Ce que nous vous demandons** (l'une ou l'autre de ces solutions nous convient)
1. Autoriser notre accès automatique à la liste des avis (par exemple en ajoutant notre adresse à votre liste d'autorisation, que nous vous communiquerons), ou
2. Nous indiquer un flux officiel (RSS, API ou export) que nous pouvons lire, ou
3. Nous ajouter à votre liste d'envoi pour recevoir les nouveaux avis par email.

Si vous préférez un autre arrangement, ou si vous avez des conditions d'utilisation à nous faire respecter, nous sommes à votre écoute. Nous serions heureux de vous présenter le service en quelques minutes [par téléphone ou en visioconférence].

Vous pouvez me joindre à [EMAIL] ou au [TÉLÉPHONE].

Avec mes remerciements et mes salutations distinguées,

Kevin [NOM]
Fondateur, AOMakity
[Adresse du site quand le domaine sera acheté] · [EMAIL] · [TÉLÉPHONE]

---

## Notes pour Kevin
- Signer à ton nom : le projet n'affiche pas PaanaHub. Le site d'AOMakity est encore sur `frontend.makony.workers.dev` ; n'indique l'adresse que si tu le souhaites.
- Ne promets que ce que nous faisons réellement : quelques requêtes par heure (le collecteur tourne toutes les heures), lien vers la source sur chaque avis, aucune modification.
- Identification des requêtes : le collecteur envoie `User-Agent: AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)` (corrigé le 30/09/2026 : l'ancienne valeur citait `makony.paanahub.com`). Si tu veux un autre email de contact, dis-le : il est dans `workers/collector/src/crawler.ts`.
- Si la DGCMP accepte de donner une liste d'autorisation, il faudra lui communiquer une adresse **fixe**. Les adresses de Cloudflare Workers ne sont pas fixes ; dans ce cas un petit serveur relais avec adresse fixe serait nécessaire (à étudier ensemble).
- Garde une trace de la réponse : elle sert à justifier la réactivation de la source (`active = 1`).
