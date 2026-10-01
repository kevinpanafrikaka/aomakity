import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";
import { officialDeadline } from "../deadline";

// Enabel : marché brut préparé par collector/src/sources/enabel.ts (déjà filtré sur « Pays : Guinée » et statut « Ouvert »). La date de clôture est
// officielle (elle prime sur l'IA) et le cahier des charges est un PDF hébergé par enabel.be. Enabel est ici l'acheteur (l'agence qui lance le marché).
interface EnabelRaw {
  id: number;
  date: string;
  title: string;
  link: string;
  reference: string | null;
  closing: string | null;
  pdfUrl: string | null;
}

function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

export async function parseEnabel(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as EnabelRaw;

  const title = decodeHtmlEntities(raw.title.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);

  await storeTender(env, {
    id: `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`,
    reference: raw.reference || `${message.sourceId}_${raw.id}`,
    title,
    description: null,
    buyer: "Enabel",
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: raw.date,
    deadlineAt: officialDeadline(raw.closing, raw.date),
    document: raw.pdfUrl ? { kind: "pdf", pdfSourceUrl: raw.pdfUrl } : { kind: "text", text: `${title}\nRéférence : ${raw.reference ?? ""}\nDate de clôture : ${raw.closing ?? ""}` },
  });
}
