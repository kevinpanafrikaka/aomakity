import type { Env } from "./types";

// Les 8 régions administratives de Guinée — seule une valeur de cette liste est acceptée
// en sortie de classification, tout le reste (y compris une invention du modèle) devient null.
const REGIONS = ["Conakry", "Boké", "Kindia", "Mamou", "Labé", "Faranah", "Kankan", "Nzérékoré"];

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

async function callAiGateway<T>(env: Env, path: string, body: unknown): Promise<T> {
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
  // Rempli seulement quand existingBuyer était déjà connu (null sinon) — voir buildPrompt.
  buyer: string | null;
}

// existingBuyer : passé par enrich.ts depuis tenders.buyer. Sert de contexte pour la région
// (le nom d'un acheteur régional le mentionne souvent, ex. "Direction Préfectorale de la
// Santé de Kindia") et, s'il est déjà connu, évite de redemander son extraction à l'IA.
export async function summarizeAndClassify(env: Env, text: string, existingBuyer: string | null): Promise<SummaryResult> {
  const prompt = buildPrompt(text, existingBuyer);
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  return parseResponse(data.text, existingBuyer);
}

function buildPrompt(text: string, existingBuyer: string | null): string {
  // Texte tronqué pour rester sous MAX_PROMPT_LENGTH côté ai-gateway (20 000 caractères) —
  // laisse de la marge pour le reste du prompt.
  const truncated = text.slice(0, 15000);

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

Pour la région, ne te contente pas de remarquer une mention évidente : cherche activement des indices de lieu dans le texte — une adresse, une mention "Lieu d'exécution", "Zone d'intervention", "Préfecture de...", "Direction Régionale/Préfectorale de...", "Mairie de...", ou le siège de l'acheteur. Si le marché est explicitement national ou multi-régions, ou si aucun indice de lieu n'apparaît nulle part dans le texte, réponds null plutôt que de deviner.

Le champ "summary" ne doit jamais être vide, même si le texte source est difficile à résumer — décris au minimum l'objet du marché en une phrase.

Réponds UNIQUEMENT avec un objet JSON valide et complet (n'oublie pas l'accolade fermante), sans aucun texte avant ou après, de cette forme exacte :
{"summary": "résumé clair en 3 à 4 phrases en français : objet du marché, conditions d'éligibilité si mentionnées, date limite de soumission si mentionnée", "region": "une seule valeur parmi ${REGIONS.join(", ")} si le texte permet de la déterminer, sinon null", "sector": "une seule valeur parmi ${SECTORS.join(", ")} — celle qui correspond le mieux au secteur d'activité concerné par ce marché, 'Autre' si aucune ne convient"${buyerField}}`;
}

function parseResponse(raw: string, existingBuyer: string | null): SummaryResult {
  try {
    // Certains modèles encadrent leur JSON de balises ```json malgré la consigne — on les retire.
    const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as { summary?: unknown; region?: unknown; sector?: unknown; buyer?: unknown };
    const region = typeof parsed.region === "string" && REGIONS.includes(parsed.region) ? parsed.region : null;
    const sector = typeof parsed.sector === "string" && SECTORS.includes(parsed.sector) ? parsed.sector : null;
    // Pas de liste fixe pour buyer (texte libre) — juste un garde-fou de longueur contre une
    // hallucination verbeuse. Seulement pertinent quand existingBuyer était null (voir buildPrompt).
    const extractedBuyer =
      !existingBuyer && typeof parsed.buyer === "string" && parsed.buyer.trim().length > 0 && parsed.buyer.trim().length <= 200
        ? parsed.buyer.trim()
        : null;
    return { summary: String(parsed.summary ?? "").trim(), region, sector, buyer: extractedBuyer };
  } catch {
    // Le modèle n'a pas renvoyé un JSON strict — on garde quand même la réponse brute comme
    // résumé plutôt que de tout perdre ; pas de région/secteur/acheteur dans ce cas.
    return { summary: raw.trim(), region: null, sector: null, buyer: null };
  }
}
