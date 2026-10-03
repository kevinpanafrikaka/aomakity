import type { Env } from "./types";
import { callAiGateway } from "./ai-gateway-client";

// Traduction française des projets IATI (AOM Projets, 03/10/2026, demande de Kevin : « la plupart des descriptions sont en anglais »).
// Un message `translateProject: <aid>` sur enrichment-queue : on lit le projet, on détecte la langue (mots courants, sans IA), on ne traduit
// que le texte en anglais, et on contrôle que chaque nombre du texte d'origine figure dans la traduction (jamais de chiffre inventé ou perdu).

export async function sourceHash(title: string, description: string | null): Promise<string> {
  const data = new TextEncoder().encode(`${title}\n${description ?? ""}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const EN_WORDS = /\b(the|and|of|to|in|for|with|will|by|is|are|on|from|that|this|as|be|an|its|their|support|programme|program|project)\b/gi;
const FR_WORDS = /\b(le|la|les|des|du|de|et|pour|dans|sur|avec|aux|un|une|est|sont|par|au|en|qui|que|ce|cette|son|ses|projet|programme)\b/gi;

const DE_WORDS = /\b(und|der|die|das|für|mit|von|zur|zum|im|den|dem|ein|eine|sowie|zu|auf|bei|durch)\b/gi;

// Anglais ou allemand (les projets du ministère allemand BMZ sont parfois en allemand) : à traduire en français.
export function looksEnglish(text: string): boolean {
  const en = (text.match(EN_WORDS) ?? []).length;
  const de = (text.match(DE_WORDS) ?? []).length;
  const fr = (text.match(FR_WORDS) ?? []).length;
  return (en >= 2 || de >= 2) && Math.max(en, de) > fr * 1.3;
}

function numbersIn(text: string): string[] {
  return (text.match(/\d[\d.,\s]*\d|\d/g) ?? []).map((n) => n.replace(/[\s.,]/g, "")).filter((n) => n.length >= 2);
}

export async function translateProject(env: Env, aid: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT title, description, translated_hash FROM dev_projects WHERE aid = ?`)
    .bind(aid)
    .first<{ title: string; description: string | null; translated_hash: string | null }>();
  if (!row) return;
  const hash = await sourceHash(row.title, row.description);
  if (row.translated_hash === hash) return;

  const text = `${row.title}\n${row.description ?? ""}`;
  if (!looksEnglish(text)) {
    // Déjà en français (ou langue non reconnue) : rien à traduire, on note seulement que ce texte a été examiné.
    await env.DB.prepare(`UPDATE dev_projects SET title_fr = NULL, description_fr = NULL, translated_hash = ? WHERE aid = ?`).bind(hash, aid).run();
    return;
  }

  const basePrompt = `Traduis en français ce projet de développement (titre et description, écrits en anglais ou en allemand). Règles strictes :
- traduction fidèle, naturelle, sans rien ajouter, retirer ni commenter ;
- garde tels quels les sigles (PNUD/UNDP, UNICEF, FAO, OMS/WHO...), les noms propres, les noms de programmes entre guillemets, les chiffres, les dates et les montants ;
- si une partie est déjà en français, laisse-la ;
- réponds UNIQUEMENT avec un objet JSON : {"title": "...", "description": "..."} (description vaut null si elle est absente).

Titre : ${row.title}
Description : ${row.description ?? "(aucune)"}`;

  // Deux essais : si des nombres du texte d'origine manquent, on le redit au modèle ; si ça manque encore, le texte reste en version
  // d'origine (marqué examiné, sans traduction) plutôt que d'afficher une traduction qui perd un chiffre.
  let missing: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const extra = attempt === 0 ? "" : `\n\nATTENTION : ta traduction précédente avait perdu ces nombres, qui doivent apparaître : ${missing.join(", ")}.`;
    const data = await callAiGateway<{ text: string }>(env, "generate", { prompt: basePrompt + extra, caller: "enrichment-translate", maxTokens: 2048 });
    const start = data.text.indexOf("{");
    const end = data.text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("traduction : pas de JSON");
    const parsed = JSON.parse(data.text.slice(start, end + 1)) as { title?: unknown; description?: unknown };
    const titleFr = typeof parsed.title === "string" ? parsed.title.trim() : "";
    let descriptionFr = typeof parsed.description === "string" && parsed.description.trim() ? parsed.description.trim() : null;
    if (!titleFr) throw new Error("traduction : titre vide");
    // Description identique au titre (cas fréquent) : le modèle peut ne la renvoyer qu'une fois.
    if (row.description && !descriptionFr && row.description.trim() === row.title.trim()) descriptionFr = titleFr;
    if (row.description && !descriptionFr) throw new Error("traduction : description vide");

    // Chaque nombre de 2 chiffres ou plus du texte d'origine doit se retrouver dans la traduction.
    const translatedNumbers = new Set(numbersIn(`${titleFr}\n${descriptionFr ?? ""}`));
    missing = numbersIn(text).filter((n) => !translatedNumbers.has(n));
    if (missing.length === 0) {
      await env.DB.prepare(`UPDATE dev_projects SET title_fr = ?, description_fr = ?, translated_hash = ? WHERE aid = ?`)
        .bind(titleFr.slice(0, 400), descriptionFr ? descriptionFr.slice(0, 2600) : null, hash, aid)
        .run();
      return;
    }
  }
  console.log(JSON.stringify({ level: "warn", worker: "enrichment", message: `traduction abandonnée pour ${aid} : nombres absents (${missing.slice(0, 3).join(", ")})` }));
  await env.DB.prepare(`UPDATE dev_projects SET title_fr = NULL, description_fr = NULL, translated_hash = ? WHERE aid = ?`).bind(hash, aid).run();
}
