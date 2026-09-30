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

## Essai du 30/09/2026 sur les 10 AO les plus récents — résultats et découvertes

Le prompt est devenu le module `workers/enrichment/src/summary-prompt.ts` (version 2), avec un contrôle de la réponse
(`parseDetailedSummary` : refus des textes à trous `[...]`, des « null »/« non précisé » écrits en clair, et **aucun détail si
le texte source fait moins de 600 caractères**). Pas encore branché dans `enrich.ts`. La route d'essai temporaire a été retirée.

**Résultat : l'essai n'a pas pu juger la richesse du prompt, car aucun des 10 AO n'avait de texte source exploitable.**
- 1er passage (sans garde-fou, texte = titre + ancien résumé) : le modèle a **inventé des conditions** (chiffre d'affaires
  minimal, pièces à fournir) et laissé des textes à trous `[indiquer l'adresse email]`. D'où le garde-fou de 600 caractères.
- 2e passage (avec garde-fou) : 0 rubrique remplie sur 10, ce qui est le comportement voulu quand il n'y a pas de texte.

**Pourquoi il n'y a pas de texte** :
- O'boulot (172 AO) : sur 14 échantillons, 13 ont pour `description` un simple lien vers un PDF joint (supabase storage) ; le
  texte visible fait 50 à 180 caractères. Ce PDF n'est **jamais téléchargé**. Le JSON brut contient pourtant des champs
  ignorés : `date_expiration` (14/14 renseignés, alors que l'extraction IA n'en trouve que 14/172), `localisation`,
  `contact_email`/`contact_tel` (vides sur l'échantillon), `organisation_logo`, `type`.
- JAO Guinée : PDF scannés ; la lecture directe donne moins de 200 caractères, et le texte de l'OCR n'est pas conservé.

**À faire avant de rejouer l'essai** : (1) télécharger les PDF joints d'O'boulot et les traiter comme ceux de JAO/ARMP ;
(2) conserver le texte extrait (colonne ou R2) pour pouvoir re-résumer sans refaire l'OCR ; (3) utiliser `date_expiration`
d'O'boulot comme date limite officielle.
