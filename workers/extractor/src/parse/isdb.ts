import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { officialDeadline } from "../deadline";
import type { NoticeType } from "../notice-type";

// BID / IsDB : avis brut préparé par collector/src/sources/isdb.ts. Le type de l'avis vient du site (champ « Tender Type »), pas du titre :
// notification d'attribution -> `attribution` (nom du gagnant en champ structuré, repris dans le texte pour que la lecture des résultats le trouve),
// avis général de passation (GPN) -> `plan`, les autres (EOI, SPN, préqualification) -> vrais appels. La date limite est officielle.
interface IsdbRaw {
  nid: string;
  title: string;
  link: string;
  listType: string | null;
  issued: string | null;
  closing: string | null;
  type: string | null;
  projectCode: string | null;
  projectTitle: string | null;
  email: string | null;
  pdfUrls: string[];
  awardName: string | null;
  awardCountry: string | null;
  awardAddress: string | null;
  body: string;
}

function noticeTypeOf(type: string): NoticeType | undefined {
  if (/contract award/i.test(type)) return "attribution";
  if (/general procurement/i.test(type)) return "plan";
  return undefined;
}

export async function parseIsdb(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as IsdbRaw;
  const title = raw.title.replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  const type = raw.type ?? raw.listType ?? "";
  const noticeType = noticeTypeOf(type);

  const header = [
    title,
    raw.projectTitle ? `Projet : ${raw.projectTitle}${raw.projectCode ? ` (${raw.projectCode})` : ""}` : "",
    `Type d'avis : ${type || "non précisé"}`,
    raw.issued ? `Date de publication : ${raw.issued}` : "",
    raw.closing && noticeType === undefined ? `Date limite de dépôt des offres : ${raw.closing}` : "",
    raw.awardName ? `Entreprise attributaire : ${raw.awardName}${raw.awardAddress ? ` — ${raw.awardAddress}` : ""}${raw.awardCountry ? ` (${raw.awardCountry})` : ""}` : "",
    raw.email ? `Contact : ${raw.email}` : "",
  ].filter(Boolean);
  const text = `${header.join("\n")}\n\n${raw.body}`.trim();

  // Le texte de la page suffit (il reprend l'avis en entier) ; sans texte utile, on lit le PDF joint.
  const usePdf = raw.body.length < 300 && raw.pdfUrls.length > 0 && !raw.awardName;
  await storeTender(env, {
    id: `${message.sourceId}_${raw.nid}`,
    reference: raw.projectCode ? `${raw.projectCode}-${raw.nid}` : `${message.sourceId}_${raw.nid}`,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: raw.issued,
    deadlineAt: noticeType === undefined ? officialDeadline(raw.closing, raw.issued) : null,
    noticeType,
    document: usePdf ? { kind: "pdf", pdfSourceUrl: raw.pdfUrls[0] as string } : { kind: "text", text },
  });
}
