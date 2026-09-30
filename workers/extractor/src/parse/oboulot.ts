import type { Env, ParserQueueMessage } from "../types";
import { storeTender, hashBytes, imageKind } from "../store";
import { decodeHtmlEntities } from "../decode-entities";
import { officialDeadline } from "../deadline";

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
  date_expiration: string | null; // date limite officielle, renseignée par l'organisation
  reference: string | null;
  lien_externe: string | null;
  source_url: string | null;
  localisation: string | null;
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

// Les 8 régions administratives de Guinée — même liste que REGIONS dans
// enrichment/src/ai-gateway-client.ts (dupliquée plutôt que partagée entre workers,
// aucun package commun dans ce monorepo pour l'instant). Trouvé le 28/09/2026 en
// investiguant le backfill région : O'boulot fournit déjà une localisation fiable dans son
// JSON brut (ex: "Conakry", "Boké"), jamais exploitée jusqu'ici alors qu'elle évite tout
// passage par l'IA pour ce champ. Une valeur qui ne correspond pas exactement (mention
// nationale comme "Guinée"/"République de Guinée", "Internationale", vide...) reste null —
// laissée à l'IA au moment de l'enrichissement plutôt que devinée ici.
const REGIONS = ["Conakry", "Boké", "Kindia", "Mamou", "Labé", "Faranah", "Kankan", "Nzérékoré"];

function regionFromLocalisation(localisation: string | null): string | null {
  if (!localisation) return null;
  return REGIONS.includes(localisation.trim()) ? localisation.trim() : null;
}

// Pièces jointes de l'annonce (30/09/2026) : la description HTML contient des liens (et parfois des images) vers des fichiers du
// stockage public d'O'boulot (…/storage/v1/object/public/…). Ils disparaissent quand on ne garde que le texte ; on les lit
// dans le HTML brut. Règle de Kevin : une annonce publiée en image est TOUJOURS récupérée, comme un PDF.
function findAttachmentUrls(html: string | null): string[] {
  if (!html) return [];
  const urls = new Set<string>();
  // Fichiers du stockage O'boulot, et liens directs vers un PDF ou une image hébergés ailleurs (ex. enabel.be/app/uploads/….pdf).
  const pattern = /(?:href|src)="(https:\/\/[^"]*(?:\/storage\/v1\/object\/public\/[^"]+|\.(?:pdf|jpe?g|png|webp)(?:\?[^"]*)?))"/gi;
  for (const m of html.matchAll(pattern)) {
    const url = decodeHtmlEntities(m[1] as string);
    try {
      const host = new URL(url).hostname;
      // Jamais d'adresse IP ni d'hôte local : seuls des sites publics nommés.
      if (!host.includes(".") || /^[\d.]+$/.test(host) || host.endsWith(".local") || host === "localhost") continue;
    } catch {
      continue;
    }
    if (/\/logos?\//i.test(url)) continue; // logos d'organisation, pas des annonces
    urls.add(url);
  }
  return [...urls].slice(0, 8);
}

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
// Texte de description jugé suffisant pour résumer sans lire les pièces jointes.
const ENOUGH_TEXT = 600;

// Télécharge les pièces jointes : le premier vrai PDF (vérifié par ses premiers octets) est rattaché à l'AO ; les images
// (JPEG, PNG, WebP) sont toutes conservées. Le reste (Word, Excel...) est ignoré. Renvoie les clés R2 rangées.
async function attachFiles(env: Env, tenderId: string, urls: string[]): Promise<{ pdfKey: string | null; imageKeys: string[] }> {
  let pdfKey: string | null = null;
  const imageKeys: string[] = [];
  for (const url of urls) {
    const response = await fetch(url).catch(() => null);
    if (!response?.ok) continue;
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_ATTACHMENT_BYTES) continue;
    const head = new Uint8Array(bytes.slice(0, 12));
    if (String.fromCharCode(...head.slice(0, 5)) === "%PDF-") {
      if (pdfKey) continue;
      pdfKey = `pdfs/src_oboulot/${tenderId}.pdf`;
      await env.PDFS.put(pdfKey, bytes, { httpMetadata: { contentType: "application/pdf" } });
      await env.DB.prepare("UPDATE tenders SET pdf_url = ?, pdf_hash = ? WHERE id = ?").bind(pdfKey, await hashBytes(bytes), tenderId).run();
      continue;
    }
    const kind = imageKind(head);
    if (!kind) continue;
    const key = `images/src_oboulot/${tenderId}/${imageKeys.length + 1}.${kind.ext}`;
    await env.PDFS.put(key, bytes, { httpMetadata: { contentType: kind.type } });
    imageKeys.push(key);
  }
  if (imageKeys.length > 0) {
    await env.DB.prepare("UPDATE tenders SET image_keys = ? WHERE id = ?").bind(JSON.stringify(imageKeys), tenderId).run();
  }
  return { pdfKey, imageKeys };
}

// Après rattachement : si le texte de l'annonce est trop court, on relit la pièce jointe (PDF, sinon images) pour le résumé.
async function reprocess(env: Env, tenderId: string, textLength: number, files: { pdfKey: string | null; imageKeys: string[] }): Promise<void> {
  if (textLength >= ENOUGH_TEXT) return;
  if (files.pdfKey) await env.ENRICHMENT_QUEUE.send({ tenderId, pdfKey: files.pdfKey });
  else if (files.imageKeys.length > 0) await env.OCR_QUEUE.send({ tenderId, pdfKey: "", imageKeys: files.imageKeys });
}

export async function parseOboulot(env: Env, message: ParserQueueMessage): Promise<void> {
  const object = await env.RAW.get(message.r2Key);
  if (!object) {
    throw new Error(`Fichier brut introuvable dans R2 : ${message.r2Key}`);
  }
  const row = await object.json<OffreRow>();

  const id = `${message.sourceId}_${row.id}`;
  const text = row.description ? stripHtml(row.description) : "";
  const attachments = findAttachmentUrls(row.description);

  // AO déjà collecté (rejeu d'un message du 30/09/2026 pour rattraper les pièces jointes) : on y rattache le PDF s'il manque.
  const existing = await env.DB.prepare("SELECT pdf_url, image_keys FROM tenders WHERE id = ?").bind(id).first<{ pdf_url: string | null; image_keys: string | null }>();
  if (existing) {
    // Anciens AO stockés sans description (avant que le texte soit conservé) : on la complète depuis le HTML brut.
    if (text) await env.DB.prepare("UPDATE tenders SET description = ? WHERE id = ? AND description IS NULL").bind(text, id).run();
    if (!existing.pdf_url && !existing.image_keys && attachments.length > 0) {
      await reprocess(env, id, text.length, await attachFiles(env, id, attachments));
    }
    return;
  }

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
    region: regionFromLocalisation(row.localisation),
    sector: null,
    marketType: "appel_offres",
    publishedAt: row.date_publication,
    deadlineAt: officialDeadline(row.date_expiration, row.date_publication),
    document: { kind: "text", text },
  });
  // Pièce jointe PDF conservée ; si le texte de l'annonce est trop court, un second résumé est fait à partir du PDF.
  if (attachments.length > 0) await reprocess(env, id, text.length, await attachFiles(env, id, attachments));
}
