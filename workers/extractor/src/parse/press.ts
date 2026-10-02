import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// Presse guinéenne (Vision Guinée, Guinée7, Guinée360, Le Révélateur 224) : article WordPress brut préparé par collector/src/sources/press.ts. Le texte de
// l'article est l'avis (ou son compte rendu) ; l'acheteur et la date limite sont lus dans le texte par l'IA. Le type d'avis (procès-verbal d'ouverture
// des plis -> attribution...) est déduit du titre par la règle commune. Chaque carte renvoie vers l'article d'origine.
interface PressPost {
  id: number;
  date: string;
  title: { rendered: string };
  link: string;
  content: { rendered: string };
}

const textOf = (html: string) =>
  decodeHtmlEntities(html.replace(/<\/(p|div|li|tr|h\d)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

export async function parsePress(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const post = JSON.parse(await object.text()) as PressPost;
  const title = decodeHtmlEntities(post.title.rendered.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);

  await storeTender(env, {
    id: `${message.sourceId}_${post.id}`,
    reference: `${message.sourceId}_${post.id}`,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: post.date.slice(0, 10),
    deadlineAt: null,
    document: { kind: "text", text: `${title}\n\n${textOf(post.content.rendered)}` },
  });
}
