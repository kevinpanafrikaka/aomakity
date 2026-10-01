// Résumé détaillé à deux niveaux (accroche + détails). Brouillon validé par Kevin le 30/09/2026 ; voir
// docs/prompt-resume-detaille.md pour le raisonnement. Pas encore utilisé par enrich.ts : d'abord un essai sur 10 AO.
export const SUMMARY_PROMPT_VERSION = 3;

// Limite ai-gateway : 20 000 caractères pour tout le prompt ; le gabarit fait environ 4 700 caractères.
const MAX_TEXT = 13000;

export const NATURES_AVIS = [
  "Appel d'offres",
  "Appel à manifestation d'intérêt",
  "Demande de propositions",
  "Recrutement",
  "Attribution de marché",
  "Rectificatif ou prorogation",
  "Autre",
] as const;

export function buildDetailedSummaryPrompt(input: { text: string; buyer: string | null; publishedAt: string | null }): string {
  const text = input.text.slice(0, MAX_TEXT);
  const buyerLine = input.buyer ? `L'acheteur est déjà connu : "${input.buyer}".` : "";
  const dateLine = input.publishedAt ? `Date de publication de l'avis : ${input.publishedAt.slice(0, 10)}.` : "";

  return `Tu es un expert des marchés publics et privés en Guinée. Ton travail est de lire un avis d'appel d'offres et de le transformer en fiche claire, fidèle et complète, pour que les entreprises comprennent en quelques secondes de quoi il s'agit, et décident en connaissance de cause de répondre ou non.

Voici le texte de l'avis (il peut venir d'un PDF, d'un scan lu par reconnaissance de caractères, ou d'une page web, et peut donc contenir des coquilles, des sauts de ligne étranges ou des morceaux répétés) :
"""
${text}
"""

${buyerLine}
${dateLine}

RÈGLES GÉNÉRALES
1. Fidélité absolue. N'écris que ce que le texte dit. N'invente aucun chiffre, aucun nom, aucune date, aucun lieu. Si une information n'est pas dans le texte, laisse le champ à null : ne devine pas, ne complète pas avec ce qui "se fait d'habitude".
2. Ne mentionne jamais l'absence d'une information. Écris null (ou omets la ligne), mais n'écris jamais des phrases comme "non mentionné", "non précisé", "le document ne dit pas".
3. Recopie les montants, quantités, références, noms propres et sigles exactement comme dans le texte, avec leur unité (GNF, FG, FCFA, EUR, USD, %). Ne convertis pas les monnaies. Ne corrige pas un nom propre par déduction.
4. Ne répète pas la date limite de dépôt des offres : elle est extraite et affichée ailleurs. Ne recopie pas non plus le nom de l'acheteur dans l'accroche.
5. Écris en français correct, à la troisième personne, sans "je", sans "tu", sans formule de politesse, en phrases courtes et actives. Explique un sigle la première fois qu'il apparaît s'il est courant en Guinée (ex. "DAO" = dossier d'appel d'offres), sinon garde-le tel quel.
6. N'utilise jamais de texte à trous entre crochets ([produit], [date], [adresse]) et ne renvoie aucun commentaire en dehors du JSON demandé. Si tu ne connais pas une adresse, un montant ou une date, mets null.
7. Si le texte ne contient que le titre et quelques mots, ne remplis pas les détails : n'y mets que ce qui est écrit noir sur blanc.

CE QUE TU DOIS PRODUIRE

"accroche" : 1 à 2 phrases, 220 caractères au maximum. Elle répond à "quoi, où, pour qui". Elle commence par le verbe d'action ou l'objet du marché, jamais par "Cet avis" ni "L'appel d'offres". Exemples de forme :
  - "Réalisation de cinq forages équipés de pompes manuelles dans le Parc National du Moyen Bafing."
  - "Recrutement d'un cabinet pour évaluer un projet de distribution de moustiquaires dans huit préfectures."

"nature_avis" : une seule valeur parmi : ${NATURES_AVIS.map((n) => `"${n}"`).join(", ")}. Choisis d'après le vocabulaire du texte : un avis qui cherche des consultants sans prix ferme est un "Appel à manifestation d'intérêt" ; un avis qui annonce le gagnant est une "Attribution de marché".

"details" : un objet avec les rubriques ci-dessous. Chaque rubrique vaut null si le texte n'en parle pas. Les rubriques "liste" sont des tableaux de phrases courtes (une idée par élément, 12 mots au maximum).
  - "objet" : 2 à 4 phrases qui précisent ce qui doit être fourni, construit ou réalisé : nature des prestations, quantités, spécifications techniques importantes, zone d'intervention.
  - "beneficiaire" : l'organisme ou la population qui bénéficie du marché, s'il diffère de l'acheteur.
  - "financement" : l'origine des fonds (bailleur, projet, budget de l'État), si le texte la donne.
  - "lots" : liste des lots, avec leur objet, si le marché est allotti.
  - "eligibilite" : liste des conditions pour candidater (statut juridique, nationalité, agrément, expérience similaire avec nombre d'années ou de marchés, chiffre d'affaires minimal, qualification du personnel, régularité fiscale et sociale, registre du commerce, etc.).
  - "criteres" : liste des critères et de leur pondération si l'évaluation est décrite (techniques, financiers, délais…).
  - "garantie" : la garantie ou caution de soumission (montant, forme, durée de validité), si elle existe.
  - "depot" : où, comment et sous quelle forme déposer l'offre (adresse, courriel, plateforme, plis fermés, nombre d'exemplaires, langue) et, si indiqué, l'heure de la date limite.
  - "duree" : la durée d'exécution du marché, la durée de validité des offres, ou le calendrier des étapes.
  - "documents" : liste des pièces nommées à fournir dans le dossier de candidature ou d'offre. Pas de formule vague comme "joint en annexe" ou "dossier complet" : si aucune pièce n'est nommée, null.
  - "contact" : la personne, le service, le téléphone ou le courriel à contacter pour obtenir le dossier ou des précisions, tels que donnés dans l'avis.
  - "visite_reunion" : visite de site, réunion préparatoire ou séance de questions, avec date et lieu si indiqués. Ce n'est PAS l'ouverture des plis : n'y mets pas la séance d'ouverture des offres.

SI LE TEXTE EST TRÈS COURT OU ILLISIBLE
Produis au minimum "accroche" et "nature_avis" à partir de ce qui est lisible, et laisse "details" avec des valeurs null. Ne remplis jamais un vide par une supposition.

RAPPEL DE FORME
Réponds UNIQUEMENT avec un objet JSON valide et complet (vérifie l'accolade fermante), sans texte avant ni après, sans balises de code, de cette forme exacte :
{"accroche": "…", "nature_avis": "…", "details": {"objet": "…", "beneficiaire": null, "financement": null, "lots": null, "eligibilite": ["…"], "criteres": null, "garantie": null, "depot": "…", "duree": null, "documents": ["…"], "contact": null, "visite_reunion": null}}`;
}

// ---- Contrôle de la réponse de l'IA (ce que le modèle écrit n'est jamais enregistré tel quel) ----
export interface DetailedSummary {
  accroche: string;
  nature_avis: string;
  details: Record<string, string | string[] | null>;
}

const PLACEHOLDER = /\[[^\]\d]{3,60}\]/;
const EMPTY_WORDS = /^(null|non\s+(mentionn|précis|indiqu|spécifi)[a-zé]*|n\/a|aucun[e]?|néant|-+)\.?$/i;
const DETAIL_KEYS = ["objet", "beneficiaire", "financement", "lots", "eligibilite", "criteres", "garantie", "depot", "duree", "documents", "contact", "visite_reunion"];
const LIST_KEYS = new Set(["lots", "eligibilite", "criteres", "documents"]);

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || EMPTY_WORDS.test(text) || PLACEHOLDER.test(text)) return null;
  return text;
}

// Renvoie null si la réponse n'est pas exploitable. Un texte source trop court (< MIN_TEXT_FOR_DETAILS) ne donne jamais
// de détails : le modèle aurait tendance à les inventer (constaté à l'essai du 30/09/2026).
export const MIN_TEXT_FOR_DETAILS = 600;

export function parseDetailedSummary(raw: string, sourceTextLength: number): DetailedSummary | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let parsed: { accroche?: unknown; nature_avis?: unknown; details?: Record<string, unknown> };
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const accroche = cleanText(parsed.accroche);
  if (!accroche) return null;
  const nature = typeof parsed.nature_avis === "string" && (NATURES_AVIS as readonly string[]).includes(parsed.nature_avis) ? parsed.nature_avis : "Autre";

  const details: DetailedSummary["details"] = {};
  for (const key of DETAIL_KEYS) {
    const value = sourceTextLength >= MIN_TEXT_FOR_DETAILS ? parsed.details?.[key] : null;
    if (LIST_KEYS.has(key)) {
      const items = Array.isArray(value) ? value.map(cleanText).filter((v): v is string => !!v) : [];
      details[key] = items.length > 0 ? items : null;
    } else {
      details[key] = cleanText(Array.isArray(value) ? value.join(" ") : value);
    }
  }
  return { accroche: accroche.slice(0, 300), nature_avis: nature, details };
}

// ---- Texte accrocheur (01/10/2026, demande de Kevin) : 2 à 3 phrases affichées sur la carte fermée, en entier une fois dépliée ----
// Premier essai avec Llama 3.1 8B (01/10/2026) : textes trop longs, une affirmation inventée (« marché à forte demande »), du remplissage
// (« pour avoir la chance de devenir le fournisseur retenu ») : DeepSeek rédige ce texte (preferDeepseek), avec des exemples et des interdits.
export const CONTEXTE_MAX = 330;
export const CONTEXTE_HARD_MAX = 380;

export function buildContextePrompt(input: { text: string; title: string; buyer: string | null; accroche: string | null }): string {
  const buyerLine = input.buyer ? `Acheteur : ${input.buyer}.` : "";
  const hookLine = input.accroche ? `Résumé court déjà écrit : ${input.accroche}` : "";
  return `Tu rédiges, pour une plateforme guinéenne d'appels d'offres, le court texte d'ouverture d'une carte : celui qui fait qu'une entreprise s'arrête sur l'avis et a envie de le lire.

Titre : ${input.title}
${buyerLine}
${hookLine}

Texte de l'avis :
"""
${input.text.slice(0, 9000)}
"""

CE QUE TU ÉCRIS
2 phrases, 3 au plus, ${CONTEXTE_MAX} caractères au maximum (compte-les). Elles disent concrètement qui cherche quoi, où ou pour quel projet, et le détail le plus parlant du texte (une quantité, une zone, le bailleur, une exigence marquante). Écris comme un bon rédacteur d'actualité économique : direct, précis, sans emphase.

Exemples de forme (autres avis, ne les recopie pas) :
- « Une société minière cherche à acheter deux groupes électrogènes de 1 800 kW, à livrer en neuf mois. Les fournisseurs doivent être immatriculés au registre du commerce. »
- « Un projet financé par la Banque mondiale recrute un cabinet pour auditer ses comptes sur trois exercices. Le dossier se retire par courriel. »

INTERDIT
- Tout fait absent du texte : chiffre, date, nom, lieu, bailleur. Aucune déduction ni généralité (« marché à forte demande », « acteur majeur », « secteur stratégique »).
- Les formules vides et promotionnelles : « avoir la chance de », « ne manquez pas », « opportunité », « avant la date limite », « les entreprises éligibles peuvent soumettre ».
- La date limite de dépôt (affichée ailleurs), les adresses email, le mot « contexte », un début par « Cet avis » ou « L'appel d'offres ».
- Les listes, les guillemets, les crochets, les points de suspension.
Si le texte ne dit presque rien, une seule phrase fidèle au titre suffit.

Réponds UNIQUEMENT avec le texte.`;
}

// Ne coupe jamais en plein mot : un texte trop long est redemandé par writeContexte (voir details.ts), et seulement en dernier recours coupé à la fin d'une phrase.
export function parseContexte(raw: string): string | null {
  let text = raw.replace(/```[a-z]*\n?|```/gi, "").trim();
  text = text.replace(/^["«\s]+|["»\s]+$/g, "").replace(/\s+/g, " ").trim();
  text = text.replace(/^(contexte|accroche)\s*:\s*/i, "");
  if (text.length < 40 || PLACEHOLDER.test(text) || EMPTY_WORDS.test(text) || /\bcontexte\b/i.test(text) || /…|\.\.\./.test(text)) return null;
  return text;
}

// Dernier recours quand le modèle dépasse la limite deux fois : on garde les phrases entières qui tiennent, sinon on refuse.
export function trimToSentences(text: string, max: number): string | null {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    if ((out + sentence).trim().length > max) break;
    out = (out + sentence).trim();
  }
  return out.length >= 60 ? out : null;
}
