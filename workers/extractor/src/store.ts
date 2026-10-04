import type { Env } from "./types";
import { ocrImage } from "./ai-gateway-client";
import { classifyNotice, type NoticeType } from "./notice-type";

export interface NormalizedTenderBase {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  buyer: string | null;
  source: string;
  sourceUrl: string;
  // Rempli seulement quand la source fournit elle-même une localisation fiable (ex: champ
  // "localisation" d'O'boulot, voir parse/oboulot.ts) — sinon laissé à null, à déterminer
  // plus tard par l'IA (enrichment, COALESCE, ne l'écrase jamais si déjà posé ici).
  region: string | null;
  sector: string | null;
  marketType: string | null;
  publishedAt: string | null;
  // Date limite officielle si la source la fournit (AAAA-MM-JJ) ; sinon null, à extraire par l'IA (enrichment).
  deadlineAt?: string | null;
  // Type d'avis imposé par la source quand le titre ne le dit pas (ex. « Contract Award » de la Banque mondiale, dont le titre est celui du marché).
  noticeType?: NoticeType;
  // Faits officiels de la source (dates, montants) placés avant le texte du document pour l'IA : ils priment sur d'éventuelles dates périmées du document.
  officialFacts?: string | null;
}

// Trois façons d'acquérir le document source selon la source : un PDF téléchargeable
// classique (ARMP, et certaines annonces 224 Business), une galerie d'images de page sans
// PDF réel, ou le texte intégral de l'avis déjà présent en clair dans le HTML — les trois
// cas coexistent sur 224 Business (voir parse/224business.ts).
export type TenderDocument =
  | { kind: "pdf"; pdfSourceUrl: string }
  | { kind: "images"; imageUrls: string[] }
  | { kind: "text"; text: string };

export interface NormalizedTender extends NormalizedTenderBase {
  document: TenderDocument;
}

export async function hashBytes(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function insertTenderRow(
  env: Env,
  tender: NormalizedTenderBase,
  pdfUrl: string | null,
  pdfHash: string | null
): Promise<boolean> {
  // Attribution, PV, plan de passation, rectificatif : conservé mais masqué ('excluded') et jamais résumé par l'IA.
  const noticeType = tender.noticeType ?? classifyNotice(tender.title);
  const status = noticeType === "opportunity" ? "active" : "excluded";
  await env.DB.prepare(
    `INSERT INTO tenders
      (id, reference, title, description, buyer, source, source_url, region, sector, market_type, published_at, deadline_at, pdf_url, pdf_hash, status, notice_type, official_facts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      tender.id,
      tender.reference,
      tender.title,
      tender.description,
      tender.buyer,
      tender.source,
      tender.sourceUrl,
      tender.region,
      tender.sector,
      tender.marketType,
      tender.publishedAt,
      tender.deadlineAt ?? null,
      pdfUrl,
      pdfHash,
      status,
      noticeType,
      tender.officialFacts ?? null
    )
    .run();

  await env.DB.prepare("UPDATE raw_pages SET status = 'processed' WHERE id = ?").bind(tender.id).run();
  // Rattache l'AO à la fiche de son acheteur quand le nom est connu (table buyer_aliases, migration 027). Un nom nouveau reste sans fiche.
  await env.DB.prepare("UPDATE tenders SET buyer_id = (SELECT buyer_id FROM buyer_aliases WHERE alias = trim(tenders.buyer)) WHERE id = ? AND buyer IS NOT NULL").bind(tender.id).run();
  return noticeType === "opportunity";
}

async function storeWithPdf(env: Env, tender: NormalizedTenderBase, pdfSourceUrl: string): Promise<void> {
  const pdfResponse = await fetch(pdfSourceUrl);
  if (!pdfResponse.ok) {
    throw new Error(`Échec de téléchargement du PDF : HTTP ${pdfResponse.status} pour ${pdfSourceUrl}`);
  }
  const pdfBytes = await pdfResponse.arrayBuffer();
  // Le fichier annoncé comme PDF est parfois une image (30/09/2026, règle de Kevin : une annonce en image est toujours
  // récupérée) : on le range alors comme une annonce en images, pour qu'il soit conservé, lu et affiché.
  if (String.fromCharCode(...new Uint8Array(pdfBytes.slice(0, 5))) !== "%PDF-" && imageKind(new Uint8Array(pdfBytes.slice(0, 12)))) {
    return storeWithImages(env, tender, [pdfSourceUrl]);
  }
  // Détection d'une page d'erreur/anti-bot stockée à la place du vrai document (vu le 04/10/2026 sur DGCMP : une
  // redirection sgcaptcha de 327 octets enregistrée comme « PDF »). On refuse tôt, avec un message clair dans les
  // journaux, plutôt que de stocker une page HTML qu'`ocr` abandonnera plus tard sans explication visible.
  if (pdfBytes.byteLength < 20000) {
    const head = new TextDecoder("latin1").decode(pdfBytes.slice(0, 500)).toLowerCase();
    if (head.includes("<html") || head.includes("<!doctype")) {
      throw new Error(`Page HTML reçue à la place du PDF (probable anti-bot) pour ${pdfSourceUrl}`);
    }
  }
  const pdfHash = await hashBytes(pdfBytes);
  const pdfKey = `pdfs/${tender.source}/${tender.id}.pdf`;
  await env.PDFS.put(pdfKey, pdfBytes, { httpMetadata: { contentType: "application/pdf" } });

  if (!(await insertTenderRow(env, tender, pdfKey, pdfHash))) {
    // Attribution, plan, rectificatif : lu quand même (résultats, marchés prévus, mises à jour), sans résumé ni alerte.
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey, noticeOnly: true });
    return;
  }

  // On ne sait pas encore distinguer un PDF scanné (image) d'un PDF texte natif sans
  // l'ouvrir — enrichment fait ce tri lui-même (bascule vers ocr-queue si le texte extrait
  // est vide/quasi-vide).
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey });
}

// Pas de PDF réel disponible (cas fréquent sur 224 Business) — les pages sont déjà des
// images individuelles, donc pas besoin du rendu PDF→image que fait le worker ocr : on
// OCRise directement ici via ai-gateway, et on envoie le texte déjà prêt à enrichment-queue.
// Type réel d'une image d'après ses premiers octets (jamais le Content-Type annoncé par la source).
export function imageKind(bytes: Uint8Array): { ext: string; type: string } | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (bytes.length > 12 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: "png", type: "image/png" };
  if (bytes.length > 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return { ext: "webp", type: "image/webp" };
  if (bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return { ext: "gif", type: "image/gif" };
  return null;
}

// Télécharge les pages d'une annonce en images et les conserve dans makony-pdfs (images/{source}/{id}/{n}.{ext}).
// Renvoie les clés dans l'ordre des pages, et les octets pour l'OCR. Une page manquante n'invalide pas les autres.
export async function saveImages(env: Env, source: string, id: string, imageUrls: string[]): Promise<Array<{ key: string; bytes: ArrayBuffer }>> {
  const saved: Array<{ key: string; bytes: ArrayBuffer }> = [];
  for (const imageUrl of imageUrls) {
    const response = await fetch(imageUrl);
    if (!response.ok) continue;
    const bytes = await response.arrayBuffer();
    const kind = imageKind(new Uint8Array(bytes));
    if (!kind) continue;
    const key = `images/${source}/${id}/${saved.length + 1}.${kind.ext}`;
    await env.PDFS.put(key, bytes, { httpMetadata: { contentType: kind.type } });
    saved.push({ key, bytes });
  }
  return saved;
}

// Pas de PDF réel disponible (cas fréquent sur 224 Business) — les pages sont déjà des
// images individuelles, donc pas besoin du rendu PDF→image que fait le worker ocr : on
// OCRise directement ici via ai-gateway, et on envoie le texte déjà prêt à enrichment-queue.
// Les images sont conservées (elles s'affichent sur la carte) ainsi que le texte lu.
async function storeWithImages(env: Env, tender: NormalizedTenderBase, imageUrls: string[]): Promise<void> {
  const images = await saveImages(env, tender.source, tender.id, imageUrls);
  const texts: string[] = [];
  for (const image of images) {
    const text = await ocrImage(env, image.bytes);
    if (text.trim()) texts.push(text.trim());
  }
  const ocrText = texts.join("\n\n");

  const opportunity = await insertTenderRow(env, tender, null, null);
  await env.DB.prepare(`UPDATE tenders SET image_keys = ?, source_text = ? WHERE id = ?`)
    .bind(images.length > 0 ? JSON.stringify(images.map((i) => i.key)) : null, ocrText ? ocrText.slice(0, 30000) : null, tender.id)
    .run();
  if (!opportunity) {
    if (ocrText) await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText, noticeOnly: true });
    return;
  }

  // pdfKey n'a pas de sens ici (pas de PDF) — ignoré par enrichment dès que ocrText est
  // fourni (voir enrichment/src/enrich.ts), donc une chaîne vide suffit.
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText });
}

// Le texte intégral de l'avis est déjà en clair dans le HTML — pas besoin d'OCR, on
// l'envoie tel quel à enrichment-queue, comme pour storeWithImages.
async function storeWithText(env: Env, tender: NormalizedTenderBase, text: string): Promise<void> {
  if (!(await insertTenderRow(env, tender, null, null))) {
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text, noticeOnly: true });
    return;
  }
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text });
}

// id/reference suivent la convention `${sourceId}_${itemId}` déjà utilisée par collector
// pour raw_pages.id (voir collector/src/enqueue.ts) — on réutilise la même valeur ici
// pour pouvoir marquer la ligne raw_pages correspondante comme traitée.
export async function storeTender(env: Env, tender: NormalizedTender): Promise<void> {
  const existing = await env.DB.prepare("SELECT id FROM tenders WHERE id = ?").bind(tender.id).first();
  if (existing) return; // déjà traité (retry de queue ou re-collecte) — rien à refaire

  if (tender.document.kind === "pdf") {
    await storeWithPdf(env, tender, tender.document.pdfSourceUrl);
  } else if (tender.document.kind === "images") {
    await storeWithImages(env, tender, tender.document.imageUrls);
  } else {
    await storeWithText(env, tender, tender.document.text);
  }
}
