import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { officialDeadline } from "../deadline";
import type { NoticeType } from "../notice-type";

// EBID : ligne du tableau « Procurement » préparée par collector/src/sources/ebid.ts (seulement les lignes « Ongoing »). Le document (PDF ou DOCX) est le
// cahier des charges ; un DOCX ne se lit pas : on garde alors l'intitulé seul. Les « NOTICE OF INTENT TO AWARD » sont des avis d'attribution (résultats) ;
// l'acheteur est l'EBID elle-même.
interface EbidRaw {
  itemId: string;
  title: string;
  link: string | null;
  deadline: string | null;
}

function noticeTypeOf(title: string): NoticeType | undefined {
  if (/intent to award|notice of award|contract award/i.test(title)) return "attribution";
  if (/general notice of procurement/i.test(title)) return "plan";
  return undefined;
}

export async function parseEbid(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as EbidRaw;
  const title = raw.title.replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);
  const noticeType = noticeTypeOf(title);
  const isPdf = !!raw.link && /\.pdf(\?|$)/i.test(raw.link);

  await storeTender(env, {
    id: `${message.sourceId}_${raw.itemId}`.slice(0, 120),
    reference: `${message.sourceId}_${raw.itemId}`.slice(0, 120),
    title,
    description: null,
    buyer: "EBID (Banque d'investissement et de développement de la CEDEAO)",
    source: message.sourceId,
    sourceUrl: raw.link ?? message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: null,
    deadlineAt: noticeType === undefined ? officialDeadline(raw.deadline, null) : null,
    noticeType,
    document: isPdf
      ? { kind: "pdf", pdfSourceUrl: raw.link as string }
      : { kind: "text", text: `${title}\nDate limite : ${raw.deadline ?? "non précisée"}\nDocument : ${raw.link ?? message.url}` },
  });
}
