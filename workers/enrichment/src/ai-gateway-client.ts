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
}

export async function summarizeAndClassify(env: Env, text: string): Promise<SummaryResult> {
  const prompt = buildPrompt(text);
  const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment" });
  return parseResponse(data.text);
}

function buildPrompt(text: string): string {
  // Texte tronqué pour rester sous MAX_PROMPT_LENGTH côté ai-gateway (20 000 caractères) —
  // laisse de la marge pour le reste du prompt.
  return `Tu es un assistant qui aide de petites entreprises guinéennes à comprendre rapidement un appel d'offres public.

Voici le texte extrait d'un document d'appel d'offres publié en Guinée :
"""
${text.slice(0, 15000)}
"""

Réponds UNIQUEMENT avec un objet JSON valide, sans aucun texte avant ou après, de cette forme exacte :
{"summary": "résumé clair en 3 à 4 phrases en français : objet du marché, conditions d'éligibilité si mentionnées, date limite de soumission si mentionnée", "region": "une seule valeur parmi ${REGIONS.join(", ")} si le document permet de la déterminer avec certitude, sinon null", "sector": "une seule valeur parmi ${SECTORS.join(", ")} — celle qui correspond le mieux au secteur d'activité concerné par ce marché, 'Autre' si aucune ne convient"}`;
}

function parseResponse(raw: string): SummaryResult {
  try {
    // Certains modèles encadrent leur JSON de balises ```json malgré la consigne — on les retire.
    const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/```\s*$/, "");
    const parsed = JSON.parse(cleaned) as { summary?: unknown; region?: unknown; sector?: unknown };
    const region = typeof parsed.region === "string" && REGIONS.includes(parsed.region) ? parsed.region : null;
    const sector = typeof parsed.sector === "string" && SECTORS.includes(parsed.sector) ? parsed.sector : null;
    return { summary: String(parsed.summary ?? "").trim(), region, sector };
  } catch {
    // Le modèle n'a pas renvoyé un JSON strict — on garde quand même la réponse brute comme
    // résumé plutôt que de tout perdre ; pas de région/secteur dans ce cas.
    return { summary: raw.trim(), region: null, sector: null };
  }
}
