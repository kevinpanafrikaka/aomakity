import type { Env, ParserQueueMessage } from "../types";
import { storeTender } from "../store";
import { decodeHtmlEntities } from "../decode-entities";

// Miroir du format stocké dans R2 par collector/src/sources/oboulot.ts — une ligne brute
// de la table Supabase "offres". Contrairement à ARMP/JAO Guinée/224 Business, il n'y a
// pas de PDF à télécharger : "description" contient déjà le texte intégral de l'avis en
// HTML (vérifié le 25/09/2026 sur un vrai exemple Enabel) — traité directement comme texte,
// sans OCR ni téléchargement.
interface OffreRow {
  id: string;
  titre: string;
  organisation_nom: string | null;
  description: string | null;
  date_publication: string | null;
  reference: string | null;
  lien_externe: string | null;
  source_url: string | null;
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

export async function parseOboulot(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const row = await object.json<OffreRow>();

  const id = `${message.sourceId}_${row.id}`;
  const text = row.description ? stripHtml(row.description) : "";

  await storeTender(env, {
    id,
    reference: row.reference ?? id,
    title: decodeHtmlEntities(row.titre),
    // Avant : null — le texte n'était utilisé qu'une fois pour l'enrichissement puis jamais
    // sauvegardé, rendant tout ré-enrichissement futur impossible sans retourner chercher le
    // JSON brut dans R2 (voir la découverte du 28/09/2026 sur les AO O'boulot sans région).
    description: text || null,
    buyer: row.organisation_nom ? decodeHtmlEntities(row.organisation_nom) : null,
    source: message.sourceId,
    sourceUrl: row.source_url ?? row.lien_externe ?? message.url,
    sector: null,
    marketType: "appel_offres",
    publishedAt: row.date_publication,
    document: { kind: "text", text },
  });
}
