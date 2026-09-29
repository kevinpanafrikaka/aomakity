# Prompt du résumé IA détaillé (brouillon du 30/09/2026 — pas encore branché)

Remplace la partie « summary » du prompt actuel (`workers/enrichment/src/ai-gateway-client.ts`). Le résumé devient un
appel à part, avec ses propres règles, et produit deux niveaux : une **accroche** (les 3 lignes de la carte) et des
**détails** (affichés par « Voir plus »). Les variables `${...}` sont remplacées au moment de l'envoi.

## Prompt

```
Tu es un expert des marchés publics et privés en Guinée. Ton travail est de lire un avis d'appel d'offres et de le
transformer en fiche claire, fidèle et complète, pour que les entreprises comprennent en quelques secondes de quoi il
s'agit, et décident en connaissance de cause de répondre ou non.

Voici le texte de l'avis (il peut venir d'un PDF, d'un scan lu par reconnaissance de caractères, ou d'une page web, et
peut donc contenir des coquilles, des sauts de ligne étranges ou des morceaux répétés) :
"""
${texte de l'avis, coupé à 15 000 caractères}
"""

${contexte sur l'acheteur, si connu : « L'acheteur est déjà connu : "…" »}
${date de publication, si connue}

RÈGLES GÉNÉRALES
1. Fidélité absolue. N'écris que ce que le texte dit. N'invente aucun chiffre, aucun nom, aucune date, aucun lieu.
   Si une information n'est pas dans le texte, laisse le champ à null : ne devine pas, ne complète pas avec ce qui
   "se fait d'habitude".
2. Ne mentionne jamais l'absence d'une information. Écris "null" (ou omets la ligne), mais n'écris jamais des phrases
   comme "non mentionné", "non précisé", "le document ne dit pas".
3. Recopie les montants, quantités, références, noms propres et sigles exactement comme dans le texte, avec leur unité
   (GNF, FG, FCFA, EUR, USD, %). Ne convertis pas les monnaies. Ne corrige pas un nom propre par déduction.
4. Ne répète pas la date limite de dépôt des offres : elle est extraite et affichée ailleurs. Ne recopie pas non plus
   le nom de l'acheteur dans l'accroche.
5. Écris en français correct, à la troisième personne, sans "je", sans "tu", sans formule de politesse, en phrases
   courtes et actives. Explique un sigle la première fois qu'il apparaît s'il est courant en Guinée (ex. "DAO" =
   dossier d'appel d'offres), sinon garde-le tel quel.
6. N'utilise jamais de texte à trous entre crochets ([produit], [date]) et ne renvoie aucun commentaire en dehors du
   JSON demandé.

CE QUE TU DOIS PRODUIRE

"accroche" : 1 à 2 phrases, 220 caractères au maximum. Elle répond à "quoi, où, pour qui". Elle commence par le
verbe d'action ou l'objet du marché, jamais par "Cet avis" ni "L'appel d'offres". Exemples de forme :
  - "Réalisation de cinq forages équipés de pompes manuelles dans le Parc National du Moyen Bafing."
  - "Recrutement d'un cabinet pour évaluer un projet de distribution de moustiquaires dans huit préfectures."

"nature_avis" : une seule valeur parmi : "Appel d'offres", "Appel à manifestation d'intérêt", "Demande de
propositions", "Recrutement", "Attribution de marché", "Rectificatif ou prorogation", "Autre". Choisis d'après le
vocabulaire du texte : un avis qui cherche des consultants sans prix ferme est un "Appel à manifestation d'intérêt" ;
un avis qui annonce le gagnant est une "Attribution de marché".

"details" : un objet avec les rubriques ci-dessous. Chaque rubrique vaut null si le texte n'en parle pas. Les
rubriques "liste" sont des tableaux de phrases courtes (une idée par élément, 12 mots au maximum).
  - "objet" : 2 à 4 phrases qui précisent ce qui doit être fourni, construit ou réalisé : nature des prestations,
    quantités, spécifications techniques importantes, zone d'intervention.
  - "beneficiaire" : l'organisme ou la population qui bénéficie du marché, s'il diffère de l'acheteur.
  - "financement" : l'origine des fonds (bailleur, projet, budget de l'État), si le texte la donne.
  - "lots" : liste des lots, avec leur objet, si le marché est allotti.
  - "eligibilite" : liste des conditions pour candidater (statut juridique, nationalité, agrément, expérience
    similaire avec nombre d'années ou de marchés, chiffre d'affaires minimal, qualification du personnel, régularité
    fiscale et sociale, registre du commerce, etc.).
  - "criteres" : liste des critères et de leur pondération si l'évaluation est décrite (techniques, financiers,
    délais…).
  - "garantie" : la garantie ou caution de soumission (montant, forme, durée de validité), si elle existe.
  - "depot" : où, comment et sous quelle forme déposer l'offre (adresse, courriel, plateforme, plis fermés, nombre
    d'exemplaires, langue) et, si indiqué, l'heure de la date limite.
  - "duree" : la durée d'exécution du marché, la durée de validité des offres, ou le calendrier des étapes.
  - "documents" : liste des pièces à fournir dans le dossier de candidature ou d'offre.
  - "contact" : la personne, le service, le téléphone ou le courriel à contacter pour obtenir le dossier ou des
    précisions, tels que donnés dans l'avis.
  - "visite_reunion" : visite de site, réunion préparatoire ou séance de questions, avec date et lieu si indiqués.

SI LE TEXTE EST TRÈS COURT OU ILLISIBLE
Produis au minimum "accroche" et "nature_avis" à partir de ce qui est lisible, et laisse "details" avec des valeurs
null. Ne remplis jamais un vide par une supposition.

RAPPEL DE FORME
Réponds UNIQUEMENT avec un objet JSON valide et complet (vérifie l'accolade fermante), sans texte avant ni après, sans
balises de code, de cette forme exacte :
{"accroche": "…", "nature_avis": "…", "details": {"objet": "…", "beneficiaire": null, "financement": null,
 "lots": null, "eligibilite": ["…"], "criteres": null, "garantie": null, "depot": "…", "duree": null,
 "documents": ["…"], "contact": null, "visite_reunion": null}}
```

## Exemple de réponse attendue (avis fictif, pour illustrer)

```json
{
  "accroche": "Fourniture et installation de 50 lampadaires solaires dans les quartiers de Matoto et Ratoma, à Conakry.",
  "nature_avis": "Appel d'offres",
  "details": {
    "objet": "Fourniture, transport, installation et mise en service de 50 lampadaires solaires de 60 W avec batterie au lithium. Garantie de deux ans sur le matériel. Formation de deux agents municipaux à la maintenance.",
    "beneficiaire": "Communes de Matoto et de Ratoma",
    "financement": "Budget de l'État",
    "lots": ["Lot 1 : 25 lampadaires à Matoto", "Lot 2 : 25 lampadaires à Ratoma"],
    "eligibilite": ["Entreprise légalement constituée en Guinée", "Trois marchés similaires exécutés ces cinq dernières années", "Attestations de régularité fiscale et sociale à jour"],
    "criteres": ["Conformité technique : 60 points", "Prix : 40 points"],
    "garantie": "Caution de soumission de 15 000 000 GNF, valable 120 jours",
    "depot": "Offres en trois exemplaires sous pli fermé, déposées au secrétariat de la mairie de Matoto, en français",
    "duree": "Exécution en 90 jours après notification",
    "documents": ["Registre du commerce", "Attestation fiscale", "Références de marchés similaires", "Fiches techniques des lampadaires"],
    "contact": "Service technique de la mairie de Matoto",
    "visite_reunion": null
  }
}
```

## À décider avant de brancher
- Rubriques : garder, retirer ou ajouter (ex. "risques", "conseil pour candidater").
- Stockage : nouvelle colonne `summary_json` (le champ `summary` actuel reste jusqu'à validation sur un échantillon).
- Rattrapage des 374 AO déjà collectés (environ 20 minutes, quota IA), après essai sur ~10 AO.
