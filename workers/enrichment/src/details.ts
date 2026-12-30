import { buildContextePrompt, buildDetailedSummaryPrompt, MIN_TEXT_FOR_DETAILS, CONTEXTE_HARD_MAX, CONTEXTE_MAX, parseContexte, parseDetailedSummary, trimToSentences, SUMMARY_PROMPT_VERSION, type DetailedSummary } from "./summary-prompt";
import { callAiGateway, datesIn } from "./ai-gateway-client";
import { focusText } from "./text-focus";
import type { Env } from "./types";

// Résumé détaillé à deux niveaux (01/10/2026) : appel à part, après le résumé principal, à partir du texte conservé (source_text).
// Tout chiffre (montant, quantité, année, date) écrit par le modèle doit figurer dans le texte source : sinon la rubrique est retirée
// (le premier essai du 30/09 avait inventé des conditions). Aucune rubrique n'est jamais complétée « au jugé ».

// Contrôle des rubriques (durci le 01/10/2026 après un cas réel : « 10 ans d'expérience » et « chiffre d'affaires de 10 millions de FCFA »
// inventés pour un avis qui n'en disait rien). Deux règles : (1) TOUT nombre écrit doit figurer dans le texte source, même court ;
// (2) la plupart des mots significatifs (5 lettres et plus) d'une rubrique ou d'un élément de liste doivent figurer dans le source.
const NUMBER_RE = /\d+(?:[ .,]\d{3})*(?:[.,]\d+)?/g;
const digitsOnly = (value: string) => value.replace(/\D/g, "");
const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

interface SourceIndex {
  numbers: Set<string>;
  digits: string;
  words: Set<string>;
  dates: Set<string>;
}

function indexSource(source: string): SourceIndex {
  const numbers = new Set<string>();
  for (const m of source.matchAll(NUMBER_RE)) {
    numbers.add(digitsOnly(m[0]));
    for (const part of m[0].split(/[ .,]/)) if (part) numbers.add(part); // « 150 000 000 » mais aussi ses morceaux
  }
  const words = new Set(fold(source).match(/[a-z]{5,}/g) ?? []);
  return { numbers, digits: digitsOnly(source), words, dates: datesIn(source) };
}

function unverifiable(text: string, index: SourceIndex): boolean {
  for (const m of text.matchAll(NUMBER_RE)) {
    const d = digitsOnly(m[0]);
    if (!d) continue;
    if (!index.numbers.has(d) && !(d.length >= 6 && index.digits.includes(d))) return true;
  }
  return [...datesIn(text)].some((date) => !index.dates.has(date));
}

// Part des mots significatifs de `text` présents dans le source ; 1 si le texte n'en a aucun.
function support(text: string, index: SourceIndex): number {
  const words = fold(text).match(/[a-z]{5,}/g) ?? [];
  if (words.length === 0) return 1;
  return words.filter((w) => index.words.has(w) || index.words.has(w.replace(/s$/, ""))).length / words.length;
}

export function verifyDetails(summary: DetailedSummary, source: string): { ok: DetailedSummary | null; dropped: number } {
  const index = indexSource(source);
  const bad = (text: string) => unverifiable(text, index) || support(text, index) < 0.6;
  if (unverifiable(summary.accroche, index)) return { ok: null, dropped: 0 };
  let dropped = 0;
  const details: DetailedSummary["details"] = {};
  for (const [key, value] of Object.entries(summary.details)) {
    if (Array.isArray(value)) {
      const kept = value.filter((item) => !bad(item));
      dropped += value.length - kept.length;
      details[key] = kept.length > 0 ? kept : null;
    } else if (typeof value === "string" && bad(value)) {
      dropped++;
      details[key] = null;
    } else {
      details[key] = value;
    }
  }
  return { ok: { ...summary, details }, dropped };
}

// `refresh` (17/10/2026) : refonte d'un résumé existant avec un meilleur modèle. Le texte accrocheur déjà présent est conservé tel quel
// et jamais ajouté à un AO qui n'en avait pas (décision de Kevin du 01/10 : pas de texte accrocheur pour les anciens AO) ; si la réponse est
// inexploitable, l'ancien résumé reste en place (l'écriture n'a lieu qu'après les contrôles).
export async function writeDetails(env: Env, tenderId: string, opts: { refresh?: boolean } = {}): Promise<void> {
  const row = await env.DB.prepare(`SELECT title, buyer, published_at, source_text, summary_details, status, notice_type FROM tenders WHERE id = ?`)
    .bind(tenderId)
    .first<{ title: string; buyer: string | null; published_at: string | null; source_text: string | null; summary_details: string | null; status: string; notice_type: string | null }>();
  if (!row || !["active", "test"].includes(row.status) || (row.notice_type && row.notice_type !== "opportunity")) return;
  const source = `${row.title}\n${row.source_text ?? ""}`;
  if ((row.source_text ?? "").length < MIN_TEXT_FOR_DETAILS) return; // trop peu de texte : le modèle inventerait

  const ask = async (extra: string) => {
    const prompt = buildDetailedSummaryPrompt({ text: focusText(source, 13000), buyer: row.buyer, publishedAt: row.published_at }) + extra;
    const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment-details", maxTokens: 2048 });
    const parsed = parseDetailedSummary(data.text, source.length);
    const verified = parsed ? verifyDetails(parsed, source) : { ok: null, dropped: 0 };
    if (!verified.ok) {
      console.log(JSON.stringify({ level: "warn", worker: "enrichment", tenderId, message: `détails refusés (${parsed ? "chiffre ou date absents du texte" : "JSON inexploitable"}) : ${data.text.slice(0, 160).replace(/\s+/g, " ")}` }));
    }
    return verified;
  };

  let result = await ask("");
  if (!result.ok) {
    // Le cache d'ai-gateway renverrait la même réponse : on change le prompt.
    result = await ask("\n\nRAPPEL : ta réponse précédente contenait un chiffre ou une date absents du texte, ou n'était pas un JSON complet. Recopie uniquement ce qui est écrit dans le texte.");
  }
  if (!result.ok) throw new Error(`détails : réponse inexploitable pour ${tenderId}`);
  let keptContexte: string | null = null;
  const merged: DetailedSummary["details"] = { ...result.ok.details };
  if (opts.refresh && row.summary_details) {
    try {
      const old = JSON.parse(row.summary_details) as { contexte?: unknown; details?: DetailedSummary["details"] };
      if (typeof old.contexte === "string" && old.contexte) keptContexte = old.contexte;
      // Une refonte ne fait jamais perdre d'information (17/10/2026) : une rubrique que le nouvel essai n'a pas pu remplir (ou a retirée au contrôle)
      // garde son ancienne valeur, qui avait passé les mêmes contrôles anti-invention contre le même texte source.
      for (const [key, value] of Object.entries(old.details ?? {})) {
        const empty = merged[key] == null || (Array.isArray(merged[key]) && (merged[key] as string[]).length === 0) || merged[key] === "";
        const hasOld = Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.length > 0;
        if (empty && hasOld) merged[key] = value;
      }
    } catch {
      // ancien JSON illisible : rien à conserver
    }
  }
  await env.DB.prepare(`UPDATE tenders SET summary_details = ? WHERE id = ?`)
    .bind(JSON.stringify({ v: SUMMARY_PROMPT_VERSION, ...result.ok, details: merged, ...(keptContexte ? { contexte: keptContexte } : {}) }), tenderId)
    .run();
  if (opts.refresh) return;
  // Texte accrocheur : un échec ne doit pas défaire les rubriques (le message contexteOnly le refera).
  try {
    await writeContexte(env, tenderId);
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "enrichment", tenderId, message: error instanceof Error ? error.message : String(error) }));
  }
}

// Texte accrocheur de la carte (champ `contexte` de summary_details, 01/10/2026). Appel court à part : il n'y touche pas aux rubriques déjà écrites.
// Mêmes contrôles anti-invention que les rubriques (tout nombre ou date du texte doit figurer dans l'avis, mots significatifs présents).
export async function writeContexte(env: Env, tenderId: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT title, buyer, source_text, summary_details, status, notice_type FROM tenders WHERE id = ?`)
    .bind(tenderId)
    .first<{ title: string; buyer: string | null; source_text: string | null; summary_details: string | null; status: string; notice_type: string | null }>();
  if (!row || !["active", "test"].includes(row.status) || (row.notice_type && row.notice_type !== "opportunity") || !row.summary_details) return;
  let current: Record<string, unknown>;
  try {
    current = JSON.parse(row.summary_details) as Record<string, unknown>;
  } catch {
    return;
  }
  const source = `${row.title}\n${row.source_text ?? ""}`;
  const index = indexSource(source);
  const accroche = typeof current.accroche === "string" ? current.accroche : null;

  const ask = async (extra: string): Promise<{ text: string | null; tooLong: number }> => {
    const prompt = buildContextePrompt({ text: focusText(source, 9000), title: row.title, buyer: row.buyer, accroche }) + extra;
    const data = await callAiGateway<{ text: string }>(env, "generate", { prompt, caller: "enrichment-contexte", maxTokens: 400, preferDeepseek: true });
    const text = parseContexte(data.text);
    if (!text) return { text: null, tooLong: 0 };
    if (unverifiable(text, index) || support(text, index) < 0.6) {
      console.log(JSON.stringify({ level: "warn", worker: "enrichment", tenderId, message: `texte accrocheur refusé : ${text.slice(0, 160)}` }));
      return { text: null, tooLong: 0 };
    }
    return { text, tooLong: text.length > CONTEXTE_MAX ? text.length : 0 };
  };

  // Jamais de coupure en plein mot : un texte trop long ou refusé est redemandé (le prompt change, donc le cache d'ai-gateway ne rejoue pas la même réponse).
  let tries = await ask("");
  if (!tries.text || tries.tooLong) {
    const reminder = tries.tooLong
      ? `\n\nTa réponse précédente faisait ${tries.tooLong} caractères : réécris-la en ${CONTEXTE_MAX} caractères maximum, en gardant des phrases entières.`
      : "\n\nTa réponse précédente contenait un fait absent du texte, une formule interdite ou un format incorrect. N'écris que ce qui figure dans l'avis.";
    const again = await ask(reminder);
    if (again.text && !again.tooLong) tries = again;
    else if (again.text) tries = again;
  }
  const contexte = tries.text ? trimToSentences(tries.text, CONTEXTE_HARD_MAX) : null;
  if (!contexte) throw new Error(`texte accrocheur : réponse inexploitable pour ${tenderId}`);
  await env.DB.prepare(`UPDATE tenders SET summary_details = ? WHERE id = ?`)
    .bind(JSON.stringify({ ...current, contexte }), tenderId)
    .run();
}
