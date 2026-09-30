import type { Env } from "./types";
import { ocrImage } from "./ai-gateway-client";
import { saveImages } from "./store";
import { decodeHtmlEntities } from "./decode-entities";

// Backfill ponctuel (28/09/2026) pour les tenders déjà enrichis avant l'amélioration du
// prompt IA région/secteur/acheteur, dont le champ region est resté null faute d'indices
// suffisants dans le seul texte alors envoyé au modèle. Ne rejoue PAS parseXxx()/storeTender
// (idempotents, no-op sur un id déjà en base) : renvoie directement à enrichment-queue le
// même texte que lors du premier passage, récupéré soit via pdf_url existant (ARMP, JAO
// Guinée, 224 Business avec PDF), soit via le raw_pages/R2 d'origine (O'boulot, 224 Business
// texte/images) — voir collector/src/enqueue.ts : enqueueRawItem crée une ligne raw_pages
// keyed by tenders.id pour les 4 sources actives, donc le contenu brut est récupérable dans
// tous les cas.

interface TenderRow {
  id: string;
  source: string;
  pdf_url: string | null;
}

interface OffreRow {
  description: string | null;
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

// Dupliqué depuis parse/224business.ts plutôt qu'exporté/réimporté : ces helpers sont des
// détails d'implémentation du HTML 224 Business, pas une API stable partagée entre parse
// (chemin de collecte normal) et backfill (chemin de rattrapage ponctuel).
function extractSingleContent(html: string): string {
  const start = html.indexOf('class="single-content"');
  if (start === -1) return html;
  const end = html.indexOf("<!-- /single-main -->", start);
  return end === -1 ? html.slice(start) : html.slice(start, end);
}

function findPageImages(contentHtml: string): string[] {
  return [...contentHtml.matchAll(/src="(https:\/\/224business\.com\/wp-content\/uploads\/[^"]+_page-\d+[^"]*\.jpg)"/gi)].map(
    (m) => m[1] as string
  );
}

export async function backfillTender(env: Env, tenderId: string): Promise<string> {
  const tender = await env.DB.prepare("SELECT id, source, pdf_url FROM tenders WHERE id = ?")
    .bind(tenderId)
    .first<TenderRow>();
  if (!tender) return "tender introuvable";

  if (tender.pdf_url) {
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: tender.pdf_url });
    return "renvoyé via pdf_url existant";
  }

  const rawPage = await env.DB.prepare("SELECT r2_key FROM raw_pages WHERE id = ?")
    .bind(tenderId)
    .first<{ r2_key: string }>();
  if (!rawPage) return "aucune ligne raw_pages — contenu source non récupérable";

  const object = await env.RAW.get(rawPage.r2_key);
  if (!object) return `objet R2 introuvable : ${rawPage.r2_key}`;

  if (tender.source === "src_oboulot") {
    const row = await object.json<OffreRow>();
    const text = row.description ? stripHtml(row.description) : "";
    if (!text) return "description vide dans le JSON brut";
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text });
    return "renvoyé via texte O'boulot récupéré";
  }

  if (tender.source === "src_224business") {
    const html = await object.text();
    const contentHtml = extractSingleContent(html);
    const pageImages = findPageImages(contentHtml);

    if (pageImages.length > 0) {
      const texts: string[] = [];
      for (const imageUrl of pageImages) {
        const imageResponse = await fetch(imageUrl);
        if (!imageResponse.ok) continue; // une page manquante ne doit pas faire échouer tout le document
        const imageBytes = await imageResponse.arrayBuffer();
        const text = await ocrImage(env, imageBytes);
        if (text.trim()) texts.push(text.trim());
      }
      const ocrText = texts.join("\n\n");
      if (!ocrText) return "OCR des images n'a rien retrouvé";
      await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText });
      return "renvoyé via OCR des images 224 Business";
    }

    const text = stripHtml(contentHtml);
    if (!text) return "aucun texte exploitable dans le HTML brut";
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text });
    return "renvoyé via texte HTML 224 Business";
  }

  return `source non gérée pour backfill sans pdf_url : ${tender.source}`;
}

// Rattrapage du 30/09/2026 : les annonces 224 Business en galerie d'images déjà collectées avaient vu leurs images jetées
// après l'OCR. On les retélécharge depuis le HTML brut (makony-raw) et on les conserve, sans relancer résumé ni OCR.
export async function backfillImages(env: Env, tenderId: string): Promise<string> {
  const tender = await env.DB.prepare("SELECT id, source, pdf_url, image_keys FROM tenders WHERE id = ?")
    .bind(tenderId)
    .first<TenderRow & { image_keys: string | null }>();
  if (!tender) return "tender introuvable";
  if (tender.image_keys) return "images déjà conservées";
  if (tender.source !== "src_224business" || tender.pdf_url) return "pas une annonce 224 Business en images";
  const rawPage = await env.DB.prepare("SELECT r2_key FROM raw_pages WHERE id = ?").bind(tenderId).first<{ r2_key: string }>();
  if (!rawPage) return "aucune ligne raw_pages";
  const object = await env.RAW.get(rawPage.r2_key);
  if (!object) return `objet R2 introuvable : ${rawPage.r2_key}`;
  const pageImages = findPageImages(extractSingleContent(await object.text()));
  if (pageImages.length === 0) return "aucune image dans le HTML brut";
  const images = await saveImages(env, tender.source, tender.id, pageImages);
  if (images.length === 0) return "aucune image téléchargeable (annonce retirée ?)";
  await env.DB.prepare("UPDATE tenders SET image_keys = ? WHERE id = ?").bind(JSON.stringify(images.map((i) => i.key)), tender.id).run();
  return `${images.length} image(s) conservée(s)`;
}
