import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { officialDeadline } from "../deadline";

// Chambre des Mines de Guinée : avis brut préparé par collector/src/sources/cmg.ts (déjà filtré sur les avis « Ouvert » hors exemples de modèle).
// La Chambre publie ici les consultations de ses membres : l'organisme acheteur est lu dans le texte de l'avis (ou dans le PDF joint) par l'IA.
interface CmgRaw {
  itemId: string;
  title: string;
  reference: string | null;
  published: string | null;
  deadline: string | null;
  link: string | null;
}

export async function parseCmg(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  const raw = JSON.parse(await object.text()) as CmgRaw;
  const title = raw.title.replace(/\s+/g, " ").trim();
  if (!title) throw new Error(`Titre introuvable pour ${message.url}`);

  const isPdf = !!raw.link && /\.pdf(\?|$)/i.test(raw.link);
  await storeTender(env, {
    id: `${message.sourceId}_${raw.itemId}`.slice(0, 120),
    reference: raw.reference || `${message.sourceId}_${raw.itemId}`,
    title,
    description: null,
    buyer: null,
    source: message.sourceId,
    sourceUrl: message.url,
    region: null,
    sector: "Énergie & Mines",
    marketType: "appel_offres",
    publishedAt: raw.published,
    deadlineAt: officialDeadline(raw.deadline, raw.published),
    document: isPdf
      ? { kind: "pdf", pdfSourceUrl: raw.link as string }
      : { kind: "text", text: `${title}\nRéférence : ${raw.reference ?? "non précisée"}\nDate de publication : ${raw.published ?? "non précisée"}\nDate limite : ${raw.deadline ?? "non précisée"}\nAvis publié sur le site de la Chambre des Mines de Guinée : ${message.url}` },
  });
}
