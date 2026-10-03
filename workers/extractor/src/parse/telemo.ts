import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// Telemo (telemo.gov.gn) : avis d'appel d'offres préparé par collector/src/sources/telemo.ts (liste + fiche). Les dates (invitation, dépôt) sont
// officielles. Le texte de l'avis arrive en HTML avec ses entités (&eacute;…) : décodé ici. Le dossier d'appel d'offres (DAO, PDF) est le document.
interface TelemoRaw {
  internalId: string;
  title: string;
  reference: string;
  status: string;
  invitedAt: string | null;
  deadlineAt: string | null;
  openingAt: string | null;
  buyer: string | null;
  procurementType: string | null;
  method: string | null;
  description: string | null;
  guarantee: string | null;
  feeText: string | null;
  pdfUrl: string | null;
  text: string;
}

function itemIdFromR2Key(r2Key: string, sourceId: string): string {
  return r2Key.slice(`raw/${sourceId}/`.length).replace(/\.[^.]+$/, "");
}

// « 2026-11-09 10:00 » -> « 09/11/2026 à 10:00 »
const frDate = (v: string) => v.replace(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?$/, (_, y, m, d, h) => `${d}/${m}/${y}${h ? ` à ${h}` : ""}`);
const clean = (v: string | null | undefined) => decodeHtmlEntities(v ?? "").replace(/\s+/g, " ").trim();

export async function parseTelemo(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as TelemoRaw;

  const title = clean(raw.title);
  if (!title) throw new Error(`Titre introuvable pour ${message.r2Key}`);
  const buyer = clean(raw.buyer) || null;
  const avis = decodeHtmlEntities(raw.text).replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  const header = [
    title,
    `Référence : ${raw.reference}`,
    buyer ? `Autorité contractante : ${buyer}` : "",
    raw.procurementType ? `Type de marché : ${clean(raw.procurementType)}` : "",
    raw.method ? `Méthode de passation : ${clean(raw.method)}` : "",
    raw.deadlineAt ? `Date limite de soumission des offres : ${raw.deadlineAt.replace(" ", " à ")}` : "",
    raw.openingAt ? `Date d'ouverture des plis : ${raw.openingAt.replace(" ", " à ")}` : "",
    raw.feeText ? `Frais d'acquisition du dossier : ${clean(raw.feeText)} GNF` : "",
    raw.guarantee ? `Garantie de soumission : ${clean(raw.guarantee)} GNF` : "",
    raw.description ? `Description : ${clean(raw.description)}` : "",
  ].filter(Boolean).join("\n");

  await storeTender(env, {
    id: `${message.sourceId}_${itemIdFromR2Key(message.r2Key, message.sourceId)}`,
    reference: raw.reference || raw.internalId,
    title,
    description: clean(raw.description) || null,
    buyer,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: null,
    marketType: "appel_offres",
    publishedAt: raw.invitedAt ?? new Date().toISOString().slice(0, 10),
    deadlineAt: raw.deadlineAt ? raw.deadlineAt.slice(0, 10) : null,
    officialFacts: [
      raw.deadlineAt ? `Date limite de dépôt des offres : ${frDate(raw.deadlineAt)} (heure locale)` : "",
      raw.openingAt ? `Ouverture des plis : ${frDate(raw.openingAt)} (heure locale)` : "",
      raw.guarantee ? `Garantie de soumission : ${clean(raw.guarantee)} GNF` : "",
      raw.feeText ? `Frais d'acquisition du dossier : ${clean(raw.feeText)} GNF` : "",
    ].filter(Boolean).join("\n") || null,
    document: raw.pdfUrl ? { kind: "pdf", pdfSourceUrl: raw.pdfUrl } : { kind: "text", text: `${header}\n\n${avis}` },
  });
}
