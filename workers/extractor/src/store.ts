import type { Env } from "./types";
import { ocrImage } from "./ai-gateway-client";
import { classifyNotice, type NoticeType } from "./notice-type";

const USER_AGENT = "AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)";

// Téléchargement binaire via ScraperAPI (gère nativement les binaires/PDFs via binary=true et contourne sgcaptcha)
async function fetchBinaryWithScraperApi(apiKey: string, url: string): Promise<ArrayBuffer> {
  const apiUrl = new URL("http://api.scraperapi.com");
  apiUrl.searchParams.set("api_key", apiKey);
  apiUrl.searchParams.set("url", url);
  apiUrl.searchParams.set("binary", "true");

  const response = await fetch(apiUrl.toString());
  if (!response.ok) {
    throw new Error(`ScraperAPI HTTP ${response.status} pour ${url}`);
  }
  const bytes = await response.arrayBuffer();
  
  // Vérifier qu'on n'a pas reçu une page HTML d'erreur
  const magic = new Uint8Array(bytes.slice(0, 5));
  const isHtml = String.fromCharCode(...magic).trim().startsWith("<");
  if (isHtml) {
    throw new Error("ScraperAPI a renvoyé du HTML au lieu d'un fichier binaire");
  }
  
  return bytes;
}

// Téléchargement binaire via Scrape.do (gère le streaming binaire des PDFs)
async function fetchBinaryWithScrapedo(token: string, url: string): Promise<ArrayBuffer> {
  const apiUrl = new URL("https://api.scrape.do");
  apiUrl.searchParams.set("token", token);
  apiUrl.searchParams.set("url", url);

  const response = await fetch(apiUrl.toString());
  if (!response.ok) {
    throw new Error(`Scrape.do HTTP ${response.status} pour ${url}`);
  }
  const bytes = await response.arrayBuffer();
  
  const magic = new Uint8Array(bytes.slice(0, 5));
  const isHtml = String.fromCharCode(...magic).trim().startsWith("<");
  if (isHtml) {
    throw new Error("Scrape.do a renvoyé du HTML au lieu d'un fichier binaire");
  }
  
  return bytes;
}

export async function fetchBinaryWithFallback(env: Env, url: string): Promise<ArrayBuffer> {
  // 1. Si SCRAPER_API_KEY est configurée, l'utiliser en priorité (paramètre binary=true)
  if (env.SCRAPER_API_KEY) {
    try {
      return await fetchBinaryWithScraperApi(env.SCRAPER_API_KEY, url);
    } catch (err) {
      console.log(JSON.stringify({ level: "warn", worker: "extractor", message: `ScraperAPI a échoué pour ${url}: ${String(err)}` }));
    }
  }

  // 2. Si SCRAPE_DO_TOKEN est configurée, l'utiliser en 2ème secours
  if (env.SCRAPE_DO_TOKEN) {
    try {
      return await fetchBinaryWithScrapedo(env.SCRAPE_DO_TOKEN, url);
    } catch (err) {
      console.log(JSON.stringify({ level: "warn", worker: "extractor", message: `Scrape.do a échoué pour ${url}: ${String(err)}` }));
    }
  }

  // 3. Fallback direct (pour les sources non protégées comme ARMP)
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`Échec de téléchargement binaire (HTTP ${response.status}) pour ${url}`);
  }
  return response.arrayBuffer();
}

export interface NormalizedTenderBase {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  buyer: string | null;
  source: string;
  sourceUrl: string;
  region: string | null;
  sector: string | null;
  marketType: string | null;
  publishedAt: string | null;
  deadlineAt?: string | null;
  noticeType?: NoticeType;
  officialFacts?: string | null;
}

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
  const noticeType = tender.noticeType ?? classifyNotice(tender.title, tender.source);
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
  await env.DB.prepare("UPDATE tenders SET buyer_id = (SELECT buyer_id FROM buyer_aliases WHERE alias = trim(tenders.buyer)) WHERE id = ? AND buyer IS NOT NULL").bind(tender.id).run();
  return noticeType === "opportunity";
}

async function storeWithPdf(env: Env, tender: NormalizedTenderBase, pdfSourceUrl: string): Promise<void> {
  const pdfBytes = await fetchBinaryWithFallback(env, pdfSourceUrl);
  await storeWithPdfBytes(env, tender, pdfBytes, pdfSourceUrl);
}

// Même logique que storeWithPdf, mais à partir d'octets déjà obtenus ailleurs (relais DGCMP
// 04/10/2026 : un appareil sur la connexion personnelle de Kevin télécharge le PDF — non
// bloqué par le même anti-bot que Cloudflare — et transmet directement les octets ici, sans
// que ce worker ne recontacte jamais lui-même le site protégé).
export async function storeWithPdfBytes(env: Env, tender: NormalizedTenderBase, pdfBytes: ArrayBuffer, pdfSourceUrl: string): Promise<void> {
  if (String.fromCharCode(...new Uint8Array(pdfBytes.slice(0, 5))) !== "%PDF-" && imageKind(new Uint8Array(pdfBytes.slice(0, 12)))) {
    return storeWithImages(env, tender, [pdfSourceUrl]);
  }
  const pdfHash = await hashBytes(pdfBytes);
  const pdfKey = `pdfs/${tender.source}/${tender.id}.pdf`;
  await env.PDFS.put(pdfKey, pdfBytes, { httpMetadata: { contentType: "application/pdf" } });

  if (!(await insertTenderRow(env, tender, pdfKey, pdfHash))) {
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey, noticeOnly: true });
    return;
  }

  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey });
}

export function imageKind(bytes: Uint8Array): { ext: string; type: string } | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (bytes.length > 12 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: "png", type: "image/png" };
  if (bytes.length > 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return { ext: "webp", type: "image/webp" };
  if (bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return { ext: "gif", type: "image/gif" };
  return null;
}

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

  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText });
}

async function storeWithText(env: Env, tender: NormalizedTenderBase, text: string): Promise<void> {
  if (!(await insertTenderRow(env, tender, null, null))) {
    await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text, noticeOnly: true });
    return;
  }
  await env.ENRICHMENT_QUEUE.send({ tenderId: tender.id, pdfKey: "", ocrText: text });
}

export async function storeTender(env: Env, tender: NormalizedTender): Promise<void> {
  const existing = await env.DB.prepare("SELECT id FROM tenders WHERE id = ?").bind(tender.id).first();
  if (existing) return;

  if (tender.document.kind === "pdf") {
    await storeWithPdf(env, tender, tender.document.pdfSourceUrl);
  } else if (tender.document.kind === "images") {
    await storeWithImages(env, tender, tender.document.imageUrls);
  } else {
    await storeWithText(env, tender, tender.document.text);
  }
}
