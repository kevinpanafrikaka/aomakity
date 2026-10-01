import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";
import { findImageUrls, findPdfUrl, htmlToText, sameNotice } from "./wp-post";

// Le Travail 224 : article WordPress brut (JSON de l'API REST, voir collector/src/sources/letravail224.ts). Un avis = un titre + un PDF
// hébergé par le site (souvent un scan : la lecture se fait par OCR, comme pour JAO Guinée) ; parfois des images ou du texte seul.
// Ce site republie des avis d'autres organismes : un avis déjà présent via une autre source est écarté.
interface WpPost {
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

export async function parseLeTravail224(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const post = JSON.parse(await object.text()) as WpPost;

  const title = decodeHtmlEntities(post.title.rendered.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  if (await alreadyElsewhere(env, message.sourceId, title)) return;

  const html = post.content.rendered;
  const pdfUrl = findPdfUrl(html);
  const imageUrls = pdfUrl ? [] : findImageUrls(html);
  const text = htmlToText(html);
  // Ni document ni texte exploitable : rien à stocker (sans erreur, pour ne pas relancer la file indéfiniment).
  if (!pdfUrl && imageUrls.length === 0 && text.length < 200) return;

  await storeTender(env, {
    id: `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`,
    reference: `${message.sourceId}_${post.id}`,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: post.date,
    document: pdfUrl ? { kind: "pdf", pdfSourceUrl: pdfUrl } : imageUrls.length > 0 ? { kind: "images", imageUrls } : { kind: "text", text: `${title}\n${decodeHtmlEntities(text)}` },
  });
}
