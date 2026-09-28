import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// Miroir du même type côté collector (collector/src/sources/armp.ts) — c'est le format
// stocké dans R2 par enqueueRawItem().
interface WpfdFile {
  ID: number;
  post_title: string;
  description: string;
  ext: string;
  size: number;
  created_time: string;
  catname: string;
  cattitle: string;
  catid: string;
  linkdownload: string;
  viewerlink: string;
}

// Mapping des catégories WPFD vers un secteur Makony lisible — catid vérifiés le 23
// sept. 2026 en inspectant le vrai trafic réseau du site (voir collector/src/sources/armp.ts).
const SECTOR_BY_CATID: Record<string, string> = {
  "49": "Travaux",
  "50": "Fournitures",
  "53": "Plans de passation de marchés",
  "60": "Prestation intellectuelle",
  "47": "Avis d'attribution de marché",
};

export async function parseArmp(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const file = await object.json<WpfdFile>();

  const id = `${message.sourceId}_${file.ID}`;

  await storeTender(env, {
    id,
    reference: id,
    title: decodeHtmlEntities(file.post_title),
    description: file.description ? decodeHtmlEntities(file.description) : null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: file.linkdownload,
    region: null,
    sector: SECTOR_BY_CATID[file.catid] ?? file.cattitle ?? null,
    marketType: file.catid === "47" ? "attribution" : "appel_offres",
    publishedAt: file.created_time,
    document: { kind: "pdf", pdfSourceUrl: file.linkdownload },
  });
}
