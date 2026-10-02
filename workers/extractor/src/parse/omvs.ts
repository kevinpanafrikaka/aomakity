import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// OMVS : article WordPress brut (collector/src/sources/omvs.ts), déjà filtré sur les avis d'appel d'offres / manifestation d'intérêt / report concernant
// la Guinée ou régionaux. Le texte de l'article est l'avis (souvent avec un PDF joint) ; la date limite est lue dans le texte (IA / expression).
interface OmvsPost {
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

export async function parseOmvs(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const post = JSON.parse(await object.text()) as OmvsPost;
  const title = decodeHtmlEntities(post.title.rendered.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);

  const body = textOf(post.content.rendered);
  const pdf = /href="(https?:\/\/[^"]+\.pdf)"/i.exec(post.content.rendered)?.[1];
  const useText = body.length >= 300 || !pdf;
  await storeTender(env, {
    id: `${message.sourceId}_${post.id}`,
    reference: `${message.sourceId}_${post.id}`,
    title,
    description: null,
    buyer: "OMVS",
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: post.date.slice(0, 10),
    deadlineAt: null,
    document: useText ? { kind: "text", text: `${title}\n\n${body}` } : { kind: "pdf", pdfSourceUrl: pdf as string },
  });
}
