import { getContainer } from "@cloudflare/containers";
import type { Env } from "./types";

// Appel du conteneur Tesseract (voir ../container/server.py). Renvoie null si le conteneur est désactivé, en erreur ou peu sûr de sa
// lecture : l'appelant retombe alors sur l'ancien chemin (JPEG du PDF, navigateur, DeepSeek).
const TIMEOUT_MS = 150_000;
// Confiance minimale (mots gardés) et quantité minimale de texte pour accepter la lecture du conteneur.
const MIN_CONFIDENCE = 80;
const MIN_TOTAL_CHARS = 200;

interface ContainerPage {
  text: string;
  confidence: number;
  words: number;
}

async function call(env: Env, path: string, body: ArrayBuffer | Uint8Array, label: string): Promise<ContainerPage[] | null> {
  if (env.CONTAINER_OCR !== "1") return null;
  try {
    const stub = getContainer(env.OCR_CONTAINER, "ocr");
    const response = await stub.fetch(new Request(`http://container${path}`, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
    if (!response.ok) throw new Error(`HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 300)}`);
    const data = await response.json<{ ok: boolean; pages?: ContainerPage[] }>();
    return data.ok && data.pages ? data.pages : null;
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Conteneur Tesseract indisponible (${label}, ${body.byteLength} octets) : ${error}` }));
    return null;
  }
}

function accept(pages: ContainerPage[] | null): string | null {
  if (!pages || pages.length === 0) return null;
  const text = pages.map((p) => p.text.trim()).filter(Boolean).join("\n\n");
  const words = pages.reduce((sum, p) => sum + p.words, 0);
  const confidence = words === 0 ? 0 : pages.reduce((sum, p) => sum + p.confidence * p.words, 0) / words;
  return text.length >= MIN_TOTAL_CHARS && confidence >= MIN_CONFIDENCE ? text : null;
}

export async function ocrPdfWithContainer(env: Env, pdf: ArrayBuffer, maxPages: number, label: string): Promise<string | null> {
  return accept(await call(env, `/ocr-pdf?max=${maxPages}`, pdf, label));
}

// Une image d'annonce : texte et confiance de cette page, ou null (l'appelant relit alors l'image avec DeepSeek).
export async function ocrImageWithContainer(env: Env, image: Uint8Array, label: string): Promise<string | null> {
  const pages = await call(env, "/ocr-image", image, label);
  const page = pages?.[0];
  return page && page.text.trim().length >= 40 && page.confidence >= MIN_CONFIDENCE ? page.text.trim() : null;
}
