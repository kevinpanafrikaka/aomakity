import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { officialDeadline } from "../deadline";

// CEDEAO : avis brut préparé par collector/src/sources/ecowas.ts (déjà filtré sur les avis ouverts). La date de clôture est officielle (elle prime sur
// l'IA) ; l'avis détaillé est un PDF hébergé par ecowas.int quand il existe.
interface EcowasRaw {
  slug: string;
  title: string;
  link: string;
  category: string;
  closing: string | null;
  published: string | null;
  pdfUrl: string | null;
}

export async function parseEcowas(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as EcowasRaw;
  const title = raw.title.replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);

  await storeTender(env, {
    id: `${message.sourceId}_${raw.slug}`.slice(0, 120),
    reference: `${message.sourceId}_${raw.slug}`.slice(0, 120),
    title,
    description: null,
    buyer: "CEDEAO (Commission de la Communauté économique des États de l'Afrique de l'Ouest)",
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: raw.published,
    deadlineAt: officialDeadline(raw.closing, raw.published),
    document: raw.pdfUrl
      ? { kind: "pdf", pdfSourceUrl: raw.pdfUrl }
      : { kind: "text", text: `${title}\nRubrique : ${raw.category}\nDate de clôture : ${raw.closing ?? "non précisée"}\nAvis complet : ${raw.link}` },
  });
}
