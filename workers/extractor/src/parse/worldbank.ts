import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";
import { officialDeadline } from "../deadline";
import { htmlToText, sameNotice } from "./wp-post";

// Banque mondiale : avis brut de l'API search.worldbank.org/api/v2/procnotices (voir collector/src/sources/worldbank.ts). Le texte de l'avis arrive
// en HTML (souvent avec des tableaux), sans PDF ni pièce jointe : traité comme un texte intégral, sans OCR. La date limite est un champ officiel
// (submission_deadline_date), qui prime donc sur l'extraction par l'IA.
interface WbNotice {
  id: string;
  bid_description?: string | null;
  bid_reference_no?: string | null;
  contact_address?: string | null;
  contact_email?: string | null;
  contact_name?: string | null;
  contact_organization?: string | null;
  contact_phone_no?: string | null;
  notice_text?: string | null;
  notice_type: string;
  procurement_method_name?: string | null;
  project_name?: string | null;
  submission_date?: string | null;
  submission_deadline_date?: string | null;
  submission_deadline_time?: string | null;
}

// Tableaux HTML -> lignes de texte « cellule | cellule », pour que les bandeaux officiels restent lisibles.
export function noticeHtmlToText(html: string): string {
  const withRows = html.replace(/<\/t[dh]>/gi, " | ").replace(/<\/tr>/gi, "\n");
  return decodeHtmlEntities(htmlToText(withRows))
    .replace(/(\s*\|\s*)+\n/g, "\n")
    .replace(/\|\s*(\|\s*)+/g, "| ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

const frDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

export function buildNoticeText(n: WbNotice, deadline: string | null): string {
  const lines = [
    decodeHtmlEntities(n.bid_description ?? ""),
    n.project_name ? `Projet : ${n.project_name}` : "",
    n.bid_reference_no ? `Référence : ${n.bid_reference_no}` : "",
    n.procurement_method_name ? `Méthode de sélection : ${n.procurement_method_name}` : "",
    deadline ? `Date limite de dépôt des offres : ${frDate(deadline)}${n.submission_deadline_time ? ` à ${n.submission_deadline_time}` : ""}` : "",
    [n.contact_name, n.contact_organization, n.contact_phone_no, n.contact_email, n.contact_address].filter(Boolean).length > 0
      ? `Contact : ${[n.contact_name, n.contact_organization, n.contact_phone_no, n.contact_email, n.contact_address].filter(Boolean).join(", ")}`
      : "",
    "",
    noticeHtmlToText(n.notice_text ?? ""),
  ];
  return lines.filter((l, i) => l || i === 7).join("\n").trim();
}

async function duplicateElsewhere(env: Env, sourceId: string, title: string): Promise<{ id: string; deadline_at: string | null } | null> {
  const { results } = await env.DB.prepare(`SELECT id, title, deadline_at FROM tenders WHERE source != ? AND created_at >= datetime('now', '-150 days')`)
    .bind(sourceId)
    .all<{ id: string; title: string; deadline_at: string | null }>();
  return results.find((row) => sameNotice(title, row.title)) ?? null;
}

export async function parseWorldBank(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const notice = JSON.parse(await object.text()) as WbNotice;

  const title = decodeHtmlEntities((notice.bid_description || notice.project_name || "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  const deadline = officialDeadline(notice.submission_deadline_date, notice.submission_date ?? null);

  // Le même avis est souvent republié par un autre site (Le Travail 224, Pub-Guinée...) : on n'en garde qu'un. Si l'autre version n'a pas de
  // date limite, on lui donne la date officielle de la Banque.
  const isAward = notice.notice_type === "Contract Award";
  // Une attribution porte le titre du marché : elle ressemble forcément à l'appel d'offres d'origine, qu'on ne doit pas confondre avec un doublon.
  const duplicate = isAward ? null : await duplicateElsewhere(env, message.sourceId, title);
  if (duplicate) {
    if (deadline && !duplicate.deadline_at) await env.DB.prepare(`UPDATE tenders SET deadline_at = ? WHERE id = ? AND deadline_at IS NULL`).bind(deadline, duplicate.id).run();
    return;
  }

  const text = buildNoticeText(notice, deadline);
  if (text.length < (isAward ? 120 : 200)) return; // rien d'exploitable

  await storeTender(env, {
    id: `${message.sourceId}_${notice.id}`,
    reference: notice.bid_reference_no || `${message.sourceId}_${notice.id}`,
    title,
    description: null,
    // `contact_organization` contient le plus souvent le nom du projet financé, pas l'acheteur : on laisse l'IA lire l'organisme dans le texte.
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: notice.submission_date ?? null,
    deadlineAt: isAward ? null : deadline,
    noticeType: isAward ? "attribution" : undefined,
    document: { kind: "text", text },
  });
}
