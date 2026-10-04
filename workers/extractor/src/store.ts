import type { Env } from "./types";
import { ocrImage } from "./ai-gateway-client";
import { classifyNotice, type NoticeType } from "./notice-type";

const USER_AGENT = "AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)";

// Téléchargement binaire (PDF, image) via Cloudflare Browser Rendering pour contourner
// l'anti-bot SiteGround (sgcaptcha) de la DGCMP — et potentiellement d'autres sources
// protégées à l'avenir. Le navigateur exécute le JavaScript de défi, obtient le cookie
// d'accès, puis intercepte la réponse binaire finale de la requête de téléchargement.
async function fetchBinaryWithBrowser(env: Env, url: string): Promise<ArrayBuffer> {
  if (!env.MYBROWSER) {
    throw new Error("Le binding MYBROWSER n'est pas configuré dans wrangler.toml.");
  }
  const puppeteer = (await import("@cloudflare/puppeteer")).default;
  const browser = await puppeteer.launch(env.MYBROWSER);
  try {
    const page = await browser.newPage();
    await page.setUserAgent(USER_AGENT);

    // Intercepter la réponse binaire du PDF via la requête réseau directement dans le navigateur.
    const responsePromise = new Promise<ArrayBuffer>((resolve, reject) => {
      page.on("response", async (response) => {
        if (response.url() === url || response.url().startsWith(url)) {
          try {
            const buffer = await response.buffer();
            resolve(buffer);
          } catch (err) {
            reject(err);
          }
        }
      });
    });

    await page.goto(url, { waitUntil: "networkidle0", timeout: 45000 });

    const bytes = await Promise.race([
      responsePromise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Timeout interception PDF")), 10000)
      ),
    ]);

    return bytes;
  } finally {
    await browser.close();
  }
}

async function fetchBinaryWithWebScrapingAI(apiKey: string, url: string): Promise<ArrayBuffer> {
  const apiUrl = new URL("https://api.webscraping.ai/html");
  apiUrl.searchParams.set("api_key", apiKey);
  apiUrl.searchParams.set("url", url);
  apiUrl.searchParams.set("js", "true");
  apiUrl.searchParams.set("proxy", "datacenter");

  const response = await fetch(apiUrl.toString(), {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`WebScraping.AI HTTP ${response.status} pour ${url}`);
  }
  return response.arrayBuffer();
}

// Téléchargement binaire avec fallback : tente d'abord Browser Rendering,
// puis bascule sur WebScraping.AI si la clé est configurée, sinon re-lève l'erreur.
export async function fetchBinaryWithFallback(env: Env, url: string): Promise<ArrayBuffer> {
  try {
    return await fetchBinaryWithBrowser(env, url);
  } catch (browserErr) {
    console.log(
      JSON.stringify({
        level: "warn",
        worker: "extractor",
        message: `Browser Rendering a échoué (${String(browserErr)}), tentative secours via WebScraping.AI pour ${url}`,
      })
    );

    if (env.WEBSCRAPING_AI_KEY) {
      return await fetchBinaryWithWebScrapingAI(env.WEBSCRAPING_AI_KEY, url);
    }

    // Fallback final : fetch classique (pour les sources non protégées)
    const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) {
      throw new Error(`Échec de téléchargement : HTTP ${response.status} pour ${url}`);
    }
    return response.arrayBuffer();
  }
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
  await env.DB.prepare("UPDATE tenders SET buyer_id = (SELECT buyer_id FROM buyer_aliases WHERE alias = trim(tenders.buyer)) WHERE id = ? AND buyer IS NOT NULL").bind(tender.id).run();
  return noticeType === "opportunity";
}

async function storeWithPdf(env: Env, tender: NormalizedTenderBase, pdfSourceUrl: string): Promise<void> {
  // Utilise fetchBinaryWithFallback au lieu de fetch() direct pour contourner
  // l'anti-bot SiteGround (sgcaptcha) de la DGCMP (et toute autre source protégée).
  const pdfBytes = await fetchBinaryWithFallback(env, pdfSourceUrl);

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
