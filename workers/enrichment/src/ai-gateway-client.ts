import { focusText } from "./text-focus";
import type { Env } from "./types";

// Les 8 régions administratives de Guinée — seule une valeur de cette liste est acceptée
// en sortie de classification, tout le reste (y compris une invention du modèle) devient null.
const REGIONS = ["Conakry", "Boké", "Kindia", "Mamou", "Labé", "Faranah", "Kankan", "Nzérékoré"];

// Valeur spéciale (décision du 28/09/2026) : marché à couverture nationale (ministère, projet
// sur toute la Guinée...). Volontairement PAS dans REGIONS ni dans /tenders/regions : ce n'est
// pas une région qu'un abonné peut suivre (ne consomme pas un des 2 emplacements du plan Pro) :
// notification/match.ts et tenders/list.ts la traitent comme correspondant à toute région.
// null reste réservé au cas "lieu introuvable / l'IA ne sait pas".
const NATIONAL = "National";
// Marché exécuté hors de Guinée (CEDEAO à Abuja, OMVS au Sénégal, EBID à Lomé...) : ajouté le 26/12/2026 pour le
// forfait Nimba, qui seul reçoit ces AO en alerte. Pas une région suivable non plus.
const INTERNATIONAL = "International";

// Taxonomie de secteurs propre à Makony — définie le 26/09/2026 après constat que le champ
// "sector" tel qu'écrit par les collecteurs est inutilisable pour du matching d'alertes :
// ARMP y stocke en fait un type de procédure ("Travaux", "Fournitures"...), 224 Business un
// thème orienté coopération internationale, JAO Guinée/O'boulot le laissent presque toujours
// vide. Remplacé par une vraie classification IA sur une liste fixe qu'on définit nous-mêmes
// (secteurs d'activité, pas types de procédure) — même mécanisme que REGIONS ci-dessus.
// Écrase désormais systématiquement le sector brut du parser (voir enrich.ts).
const SECTORS = [
  "BTP & Construction",
  "Fournitures & Équipements",
  "Services & Conseil",
  "Santé",
  "Éducation & Formation",
  "Agriculture & Environnement",
  "Énergie & Mines",
  "Transport & Logistique",
  "Télécoms & Numérique",
  "Finance & Banque",
  "Administration publique & Gouvernance",
  "ONG & Coopération internationale",
  "Autre",
];

// Nature du marché (ajout du 29/09/2026), utile pour affiner le secteur : une entreprise de travaux ne veut pas
// les fournitures d'un même secteur "BTP & Construction". Distincte de tenders.market_type (appel_offres /
// attribution), qui ne dit que la nature de l'avis. Définitions des marchés publics :
//   Fournitures = achat de biens à livrer ; Travaux = construction ou réalisation d'ouvrages ;
//   Services = prestations courantes (gardiennage, nettoyage, transport, communication...) ;
//   Consultance = prestations intellectuelles (études, audits, formation, assistance technique).
const PROCUREMENT_TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];
const PROCUREMENT_RULES = `- Fournitures : achat de biens à livrer (matériel, équipements, médicaments, véhicules, matériaux...).
- Travaux : construction, réhabilitation, forage ou réalisation d'ouvrages.
- Services : prestations courantes (gardiennage, nettoyage, transport, communication, maintenance...).
- Consultance : prestations intellectuelles (études, audits, formation, assistance technique, recrutement de consultant ou de cabinet).`;

export async function callAiGateway<T>(env: Env, path: string, body: unknown): Promise<T> {
  const response = await env.AI_GATEWAY.fetch(`https://internal/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.INTERNAL_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`ai-gateway ${path} : HTTP ${response.status} — ${await response.text()}`);
  }

  return response.json<T>();
}

export async function extractPdfText(env: Env, pdfKey: string): Promise<string> {
  const data = await callAiGateway<{ text: string }>(env, "extract-pdf", { pdfKey });
  return data.text;
}

export interface SummaryResult {
  summary: string;
  region: string | null;
  sector: string | null;
  procurementType: string | null;
  // Date limite de dépôt des offres (AAAA-MM-JJ), null si absente du texte ou invalide.
  deadline: string | null;
  // Rempli seulement quand existingBuyer était déjà connu (null sinon) — voir buildPrompt.
  buyer: string | null;
}

// existingBuyer : passé par enrich.ts depuis tenders.buyer. Sert de contexte pour la région
// (le nom d'un acheteur régional le mentionne souvent, ex. "Direction Préfectorale de la
// Santé de Kindia") et, s'il est déjà connu, évite de redemander son extraction à l'IA.
export async function summarizeAndClassify(env: Env, text: string, existingBuyer: string | null): Promise<SummaryResult> {
  // Contrôle du 30/09/2026 : un résumé d'AO JAO annonçait une date limite (24/02/2024) absente du document. Toute date
  // écrite dans le résumé doit figurer dans le texte source.
  // Correctif du soir même : lever une erreur ne servait à rien, car ai-gateway met les réponses en cache par prompt — les
  // 3 réessais de la file recevaient la MÊME réponse fautive et le message était abandonné (AO bloqué sans résumé, vu sur
  // src_jaoguinee_7734). On redemande donc avec un prompt différent (la date fautive est interdite, ce qui contourne le
  // cache) ; si l'IA s'obstine, on retire du résumé les phrases qui citent la date inventée plutôt que de bloquer l'AO.
  const sourceDates = datesIn(text);
  const inventedIn = (summary: string) => [...datesIn(summary)].filter((d) => !sourceDates.has(d));
  const ask = async (extra: string) => {
    const data = await callAiGateway<{ text: string }>(env, "generate", { prompt: buildPrompt(text, existingBuyer) + extra, caller: "enrichment" });
    return parseResponse(data.text, existingBuyer);
  };

  let result = await ask("");
  let invented = inventedIn(result.summary);
  if (invented.length > 0) {
    result = await ask(`\n\nRAPPEL : ta réponse précédente citait la date ${invented.join(", ")}, qui n'apparaît pas dans le document. N'écris aucune date absente du texte.`);
    invented = inventedIn(result.summary);
  }
  if (invented.length > 0) {
    // Dernier recours : on garde les phrases sans date inventée. Une date limite déjà rejetée par plausibleDeadline n'est pas enregistrée.
    const kept = result.summary.split(/(?<=[.!?])\s+/).filter((sentence) => inventedIn(sentence).length === 0).join(" ").trim();
    if (!kept) throw new Error(`Réponse IA : date absente du document (${invented[0]}) : ${result.summary.slice(0, 100)}`);
    result = { ...result, summary: kept };
  }
  return result;
}

const MONTHS: Record<string, string> = {
  janvier: "01", fevrier: "02", mars: "03", avril: "04", mai: "05", juin: "06", juillet: "07",
  aout: "08", septembre: "09", octobre: "10", novembre: "11", decembre: "12",
};

// Toutes les dates complètes d'un texte, ramenées à AAAA-MM-JJ (« 24/02/2024 », « 19 Octobre 2026 »...).
export function datesIn(text: string): Set<string> {
  const found = new Set<string>();
  const folded = text.replace(/<br\s*\/?>/gi, " ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const pad = (n: string) => n.padStart(2, "0");
  for (const m of folded.matchAll(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(20\d\d)\b/g)) found.add(`${m[3]}-${pad(m[2]!)}-${pad(m[1]!)}`);
  for (const m of folded.matchAll(/\b(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{2})\b(?![\/.-]?\d)/g)) found.add(`20${m[3]}-${pad(m[2]!)}-${pad(m[1]!)}`);
  for (const m of folded.matchAll(/\b(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(20\d\d)\b/g)) {
    found.add(`${m[3]}-${MONTHS[m[2]!]}-${pad(m[1]!)}`);
  }
  return found;
}

function buildPrompt(text: string, existingBuyer: string | null): string {
  // Texte tronqué pour rester sous MAX_PROMPT_LENGTH côté ai-gateway (20 000 caractères) —
  // laisse de la marge pour le reste du prompt.
  // Début + fin + lignes de date limite (focusText) : une date écrite à la dernière page ne doit plus être perdue (01/10/2026).
  const truncated = focusText(text, 15000);

  const buyerContext = existingBuyer
    ? `L'acheteur de ce marché est déjà connu : "${existingBuyer}". Utilise ce nom pour t'aider à déterminer la région (un acheteur régional le mentionne souvent dans son nom, ex. "Direction Préfectorale de la Santé de Kindia").`
    : `L'acheteur de ce marché n'est pas encore connu — cherche son nom dans le texte (maître d'ouvrage, autorité contractante, ministère, direction, mairie...) et inclus-le dans ta réponse.`;

  const buyerField = existingBuyer
    ? ""
    : `, "buyer": "nom de l'acheteur/autorité contractante trouvé dans le texte, sinon null"`;

  return `Tu es un assistant qui aide de petites entreprises guinéennes à comprendre rapidement un appel d'offres public.

Voici le texte extrait d'un document d'appel d'offres publié en Guinée :
"""
${truncated}
"""

${buyerContext}

Pour la région, ne te contente pas de remarquer une mention évidente : cherche activement des indices de lieu dans le texte — une adresse, une mention "Lieu d'exécution", "Zone d'intervention", "Préfecture de...", "Direction Régionale/Préfectorale de...", "Mairie de...", ou le siège de l'acheteur. Si le marché couvre explicitement toute la Guinée, ou plusieurs régions sans en désigner une, réponds "${NATIONAL}". Si le lieu d'exécution est entièrement hors de Guinée (autre pays, siège d'une organisation régionale à l'étranger), réponds "${INTERNATIONAL}". Si aucun indice de lieu n'apparaît nulle part dans le texte, réponds null plutôt que de deviner.

N'invente rien et n'utilise jamais de texte à trous entre crochets (comme [produit] ou [date]) : si une information n'est pas dans le document, ne la mentionne pas dans le résumé. Chaque nom d'organisation, montant et date que tu écris doit apparaître tel quel dans le texte ci-dessus ; ne complète jamais avec ce qui te semble vraisemblable. Si le texte est très court ou peu lisible, résume seulement ce qu'il dit clairement.

Pour "procurement_type", choisis la nature du marché :
${PROCUREMENT_RULES}
Si le marché mélange plusieurs natures, retiens la principale. Si tu ne peux pas trancher, réponds null.

Pour "deadline", cherche la date limite de dépôt/soumission des offres ou des candidatures (pas la date d'ouverture des plis, ni de visite de site, ni de publication). Écris-la au format AAAA-MM-JJ. Si l'année n'est pas écrite, déduis-la de la date de publication ou du contexte. Si aucune date limite n'apparaît dans le texte, réponds null : n'invente jamais de date.

Le champ "summary" ne doit jamais être vide, même si le texte source est difficile à résumer — décris au minimum l'objet du marché en une phrase.

Réponds UNIQUEMENT avec un objet JSON valide et complet (n'oublie pas l'accolade fermante), sans aucun texte avant ou après, de cette forme exacte :
{"summary": "résumé clair en 3 à 4 phrases en français : objet du marché, conditions d'éligibilité si mentionnées, date limite de soumission si mentionnée", "region": "une seule valeur parmi ${REGIONS.join(", ")}, ${NATIONAL}, ${INTERNATIONAL} ou null (voir règles ci-dessus)", "sector": "une seule valeur parmi ${SECTORS.join(", ")} — celle qui correspond le mieux au secteur d'activité concerné par ce marché, 'Autre' si aucune ne convient", "procurement_type": "une seule valeur parmi ${PROCUREMENT_TYPES.join(", ")} ou null", "deadline": "date limite de dépôt des offres au format AAAA-MM-JJ, ou null (voir règle ci-dessus)"${buyerField}}`;
}

// Un résumé de texte à trous ("[produit/service]") signale une hallucination du modèle,
// constaté sur 5 AO ARMP le 28/09/2026.
const PLACEHOLDER_PATTERN = /\[[^\]\d]{3,40}\]/;

function parseResponse(raw: string, existingBuyer: string | null): SummaryResult {
  // Certains modèles encadrent leur JSON de balises ```json ou d'une phrase d'intro ("Voici
  // l'objet JSON correspondant :") malgré la consigne : on isole le premier objet {...}.
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error(`Réponse IA sans objet JSON : ${raw.slice(0, 120)}`);
  }

  let parsed: { summary?: unknown; region?: unknown; sector?: unknown; procurement_type?: unknown; buyer?: unknown; deadline?: unknown };
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    // JSON invalide ou tronqué : on échoue (la file réessaie) plutôt que d'enregistrer du JSON
    // brut comme résumé et de perdre région/secteur en silence (28/09/2026 : 31 AO touchés).
    throw new Error(`Réponse IA : JSON invalide ou tronqué : ${raw.slice(0, 120)}`);
  }

  const summary = String(parsed.summary ?? "").trim();
  if (summary && PLACEHOLDER_PATTERN.test(summary)) {
    throw new Error(`Réponse IA : texte à trous : ${summary.slice(0, 120)}`);
  }

  const region =
    typeof parsed.region === "string" && (REGIONS.includes(parsed.region) || parsed.region === NATIONAL || parsed.region === INTERNATIONAL)
      ? parsed.region
      : null;
  const sector = typeof parsed.sector === "string" && SECTORS.includes(parsed.sector) ? parsed.sector : null;
  const procurementType =
    typeof parsed.procurement_type === "string" && PROCUREMENT_TYPES.includes(parsed.procurement_type)
      ? parsed.procurement_type
      : null;
  // Pas de liste fixe pour buyer (texte libre) : juste un garde-fou de longueur contre une
  // hallucination verbeuse. Seulement pertinent quand existingBuyer était null (voir buildPrompt).
  const extractedBuyer =
    !existingBuyer && typeof parsed.buyer === "string" && parsed.buyer.trim().length > 0 && parsed.buyer.trim().length <= 200
      ? parsed.buyer.trim()
      : null;
  return { summary, region, sector, procurementType, deadline: normalizeDeadline(parsed.deadline), buyer: extractedBuyer };
}

// Classement seul de la nature du marché, à partir du titre et du résumé déjà enregistrés (sans PDF ni OCR) :
// sert au rattrapage des AO enrichis avant l'ajout de procurement_type (voir enrich.ts, classifyOnly).
export async function classifyProcurementType(env: Env, title: string, summary: string | null): Promise<string | null> {
  const prompt = `Classe ce marché public guinéen selon sa nature.

Titre : ${title.slice(0, 500)}
Résumé : ${(summary ?? "").slice(0, 1500)}

Natures possibles :
${PROCUREMENT_RULES}

Si le marché mélange plusieurs natures, retiens la principale. Si tu ne peux pas trancher, réponds null.
Réponds UNIQUEMENT avec un objet JSON valide : {"procurement_type": "${PROCUREMENT_TYPES.join(" | ")} | null"}`;
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  const start = data.text.indexOf("{");
  const end = data.text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error(`Réponse IA sans objet JSON : ${data.text.slice(0, 120)}`);
  let parsed: { procurement_type?: unknown };
  try {
    parsed = JSON.parse(data.text.slice(start, end + 1));
  } catch {
    throw new Error(`Réponse IA : JSON invalide ou tronqué : ${data.text.slice(0, 120)}`);
  }
  return typeof parsed.procurement_type === "string" && PROCUREMENT_TYPES.includes(parsed.procurement_type)
    ? parsed.procurement_type
    : null;
}

// Garde-fou sur une date rendue par l'IA : format AAAA-MM-JJ, date réelle, année plausible (2025 à 2031). Le reste
// (antérieure à la publication) est vérifié par l'appelant, qui connaît la date de publication.
export function normalizeDeadline(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const text = value.trim();
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) return null;
  const year = date.getUTCFullYear();
  return year >= 2020 && year <= 2031 ? text : null;
}

// Rattrapage : extrait seulement la date limite à partir d'un texte déjà en base (voir enrich.ts, deadlineOnly).
export async function extractDeadline(env: Env, text: string, publishedAt: string | null): Promise<string | null> {
  const prompt = `Voici le texte d'un appel d'offres publié en Guinée.
"""
${focusText(text, 15000)}
"""

Date du jour : ${new Date().toISOString().slice(0, 10)}. ${publishedAt ? `Date de publication : ${publishedAt.slice(0, 10)}.` : ""}

Trouve la date limite de dépôt/soumission des offres ou des candidatures (pas la date d'ouverture des plis, ni de visite de site, ni de publication). Écris-la au format AAAA-MM-JJ. Si l'année n'est pas écrite, déduis-la de la date de publication. Si aucune date limite n'apparaît, réponds null : n'invente jamais de date.
Réponds UNIQUEMENT avec un objet JSON valide : {"deadline": "AAAA-MM-JJ ou null"}`;
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  const start = data.text.indexOf("{");
  const end = data.text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error(`Réponse IA sans objet JSON : ${data.text.slice(0, 120)}`);
  let parsed: { deadline?: unknown };
  try {
    parsed = JSON.parse(data.text.slice(start, end + 1));
  } catch {
    throw new Error(`Réponse IA : JSON invalide ou tronqué : ${data.text.slice(0, 120)}`);
  }
  return normalizeDeadline(parsed.deadline);
}

// Titre lisible (30/09/2026) : les titres ARMP sont des noms de fichier (« MSHP - AAOR »). Écrit à partir du titre d'origine, du
// résumé et de l'acheteur déjà connus ; refusé si un nombre du titre proposé ne figure ni dans le résumé ni dans l'original.
export async function generateTitle(env: Env, title: string, summary: string | null, buyer: string | null): Promise<string | null> {
  if (!summary || summary.trim().length < 40) return null;
  const prompt = `Voici un appel d'offres publié en Guinée.
Titre d'origine (souvent un nom de fichier) : ${title.slice(0, 200)}
Acheteur : ${buyer ?? "inconnu"}
Résumé : ${summary.slice(0, 1500)}

Écris un titre clair en français pour cet avis, de 50 à 120 caractères : le type d'avis (Appel d'offres, Avis à manifestation d'intérêt, Demande de prix, Recrutement...) suivi de l'objet, et de l'organisation si elle tient. N'ajoute aucune information absente du résumé, aucun code de fichier ni mot comme « signer » ou « version ».
Réponds UNIQUEMENT avec un objet JSON valide : {"title": "..."}`;
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  const start = data.text.indexOf("{");
  const end = data.text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let parsed: { title?: unknown };
  try {
    parsed = JSON.parse(data.text.slice(start, end + 1));
  } catch {
    return null;
  }
  const candidate = typeof parsed.title === "string" ? parsed.title.replace(/\s+/g, " ").trim() : "";
  if (candidate.length < 15 || candidate.length > 160 || /\[.*\]/.test(candidate)) return null;
  const known = `${title} ${summary}`;
  const knownDigits = new Set(known.match(/\d+/g) ?? []);
  for (const number of candidate.match(/\d{2,}/g) ?? []) if (!knownDigits.has(number)) return null; // chiffre inventé
  // Le type d'avis du titre d'origine prime sur celui déduit du résumé : « AMI » = avis à manifestation d'intérêt, jamais « appel d'offres ».
  if (/\bAMI\b|manifestation/i.test(title) && !/manifestation/i.test(candidate)) {
    return candidate.replace(/^(?:Appel d['’]offres(?: national| ouvert)?)\s*[:\-–]?\s*/i, "Avis à manifestation d'intérêt : ");
  }
  return candidate;
}
