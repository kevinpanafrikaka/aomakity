import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// J360 (30/09/2026) : fiche de détail HTML. On ne lit QUE ce que la page montre à un visiteur sans compte : titre, lieu, date limite, date de
// mise en ligne. L'acheteur est « réservé aux abonnés » sur la page : on ne le reprend pas, même si le balisage structuré (JSON-LD)
// contient un vendeur. Les documents sont réservés aux abonnés : aucun n'est téléchargé. Le texte envoyé au résumé se limite donc au titre
// et à la date limite (l'IA ne doit rien inventer au-delà).
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function clean(text: string): string {
  return decodeHtmlEntities(text.replace(/\\/g, "").replace(/&#x27;|&#39;/g, "'")).replace(/\s+/g, " ").trim();
}

function field(html: string, name: string): string | null {
  const m = new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`).exec(html);
  return m ? (m[1] as string) : null;
}

function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

const norm = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(appels? d ?offres?|avis|guinee|sa|s\.a)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Avis déjà présent via une autre source (JAO Guinée, 224 Business, ARMP, O'boulot) : même titre une fois normalisé, ou l'un contient l'autre.
async function alreadyElsewhere(env: Env, title: string): Promise<boolean> {
  const mine = norm(title);
  if (mine.length < 15) return false;
  const { results } = await env.DB.prepare(`SELECT title FROM tenders WHERE source != 'src_j360' AND created_at >= datetime('now', '-120 days')`).all<{ title: string }>();
  return results.some((row) => {
    const other = norm(row.title);
    return other.length >= 15 && (other === mine || (Math.min(other.length, mine.length) >= 25 && (other.includes(mine) || mine.includes(other))));
  });
}

export async function parseJ360(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const html = await object.text();

  const title = clean(field(html, "name") ?? /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "") ?? "");
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  // Offres d'emploi : ce ne sont pas des appels d'offres.
  if (/^offres?\s+d.emplois?\b/i.test(title)) return;
  // Zone : on ne garde que ce qui concerne la Guinée.
  if (!/guin[ée]e/i.test(html.slice(0, 20000))) return;
  if (await alreadyElsewhere(env, title)) return;

  const deadline = field(html, "validThrough")?.slice(0, 10) ?? null;
  const created = field(html, "dateCreated")?.slice(0, 10) ?? null;
  let text = `${title}\nLieu : Guinée`;
  if (deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    const [y, m, d] = deadline.split("-").map(Number) as [number, number, number];
    text += `\nDate limite de dépôt : ${d} ${MONTHS[m - 1]} ${y}`;
  }

  const id = `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`;
  await storeTender(env, {
    id,
    reference: id,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: created,
    deadlineAt: deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? deadline : null,
    document: { kind: "text", text },
  });
}
