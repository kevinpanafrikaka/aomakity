import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";
import { findImageUrls, findPdfUrl, htmlToText, sameNotice } from "./wp-post";

// Guinée Jobs : annonce WordPress brute (type `job`, voir collector/src/sources/guineejobs.ts). La rubrique « Appels d'offres » était vide le
// 01/10/2026 : ce parseur suit le modèle de Pub-Guinée (PDF > images > texte) et n'a pas encore vu d'avis réel. Les doublons avec les
// autres sources sont écartés par le titre.
interface WpJob {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

async function alreadyElsewhere(env: Env, sourceId: string, title: string): Promise<boolean> {
  const { results } = await env.DB.prepare(`SELECT title FROM tenders WHERE source != ? AND created_at >= datetime('now', '-120 days')`).bind(sourceId).all<{ title: string }>();
  return results.some((row) => sameNotice(title, row.title));
}

export async function parseGuineeJobs(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const job = JSON.parse(await object.text()) as WpJob;

  const title = decodeHtmlEntities(job.title.rendered.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  if (await alreadyElsewhere(env, message.sourceId, title)) return;

  const html = job.content.rendered;
  const pdfUrl = findPdfUrl(html);
  const imageUrls = pdfUrl ? [] : findImageUrls(html);
  const text = htmlToText(html);
  if (!pdfUrl && imageUrls.length === 0 && text.length < 200) return; // rien d'exploitable (sans erreur, pour ne pas relancer la file)

  await storeTender(env, {
    id: `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`,
    reference: `${message.sourceId}_${job.id}`,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: job.date,
    document: pdfUrl ? { kind: "pdf", pdfSourceUrl: pdfUrl } : imageUrls.length > 0 ? { kind: "images", imageUrls } : { kind: "text", text: `${title}\n${decodeHtmlEntities(text)}` },
  });
}
