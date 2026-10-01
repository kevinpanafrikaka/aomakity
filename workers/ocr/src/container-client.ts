import { getContainer } from "@cloudflare/containers";
import type { Env } from "./types";

// Appel du conteneur Tesseract (voir ../container/server.py). Renvoie null si le conteneur est désactivé, en erreur ou peu sûr de sa
// lecture : l'appelant retombe alors sur l'ancien chemin (JPEG du PDF, navigateur, DeepSeek).
// Le conteneur lit toutes les pages (budget de 170 s côté serveur, voir container/server.py) : l'appelant attend un peu plus.
const TIMEOUT_MS = 240_000;
// Garde-fou contre un document démesuré, pas une économie (le conteneur coûte le même prix, à la seconde, quel que soit le nombre de pages).
export const MAX_PDF_PAGES = 80;
// Confiance minimale (mots gardés) et quantité minimale de texte pour accepter la lecture du conteneur.
const MIN_CONFIDENCE = 80;
const MIN_TOTAL_CHARS = 200;

interface ContainerPage {
  page?: number;
  text: string;
  confidence: number;
  words: number;
  native?: boolean; // page lue directement dans la couche de texte du PDF (sans OCR)
}

async function call(env: Env, path: string, body: ArrayBuffer | Uint8Array, label: string): Promise<ContainerPage[] | null> {
  if (env.CONTAINER_OCR !== "1") return null;
  try {
    const stub = getContainer(env.OCR_CONTAINER, "ocr");
    const response = await stub.fetch(new Request(`http://container${path}`, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
    if (!response.ok) throw new Error(`HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 300)}`);
    const data = await response.json<{ ok: boolean; pages?: ContainerPage[]; total?: number; skipped?: number[] }>();
    if (data.skipped && data.skipped.length > 0) {
      console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Pages non lues (${label}) : ${data.skipped.join(",")} sur ${data.total ?? "?"}` }));
    }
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

// Plan de passation (classeur Excel, souvent déguisé en PDF, ou PDF à tableaux) lu par le conteneur sans IA : toutes les lignes (01/10/2026).
export interface PlanRow {
  number: string | null;
  object: string;
  amount: number | null;
  method: string | null;
  deadline: string | null; // AAAA-MM-JJ
  sheet: string;
  category: string | null; // Fournitures | Travaux | Consultance | Services
}
export interface PlanRowsResult {
  authority: string | null;
  year: string | null;
  rows: PlanRow[];
}

export async function planRowsWithContainer(env: Env, file: ArrayBuffer, label: string): Promise<PlanRowsResult | null> {
  if (env.CONTAINER_OCR !== "1") return null;
  try {
    const stub = getContainer(env.OCR_CONTAINER, "ocr");
    const response = await stub.fetch(new Request("http://container/plan-rows", { method: "POST", body: file, signal: AbortSignal.timeout(TIMEOUT_MS) }));
    if (!response.ok) throw new Error(`HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 300)}`);
    const data = await response.json<{ ok: boolean } & PlanRowsResult>();
    return data.ok ? { authority: data.authority, year: data.year, rows: data.rows } : null;
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Lecture du plan impossible (${label}) : ${error}` }));
    return null;
  }
}

// Vecteurs de sens (384 dimensions, normalisés) pour « AO similaires » : MiniLM multilingue dans le conteneur (route /embed).
export async function embedWithContainer(env: Env, texts: string[]): Promise<number[][] | null> {
  if (env.CONTAINER_OCR !== "1") return null;
  try {
    const stub = getContainer(env.OCR_CONTAINER, "ocr");
    const response = await stub.fetch(
      new Request("http://container/embed", { method: "POST", body: JSON.stringify({ texts }), signal: AbortSignal.timeout(TIMEOUT_MS) })
    );
    if (!response.ok) throw new Error(`HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 300)}`);
    const data = await response.json<{ ok: boolean; vectors?: number[][] }>();
    return data.ok && data.vectors ? data.vectors : null;
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "ocr", message: `Conteneur indisponible (embed, ${texts.length} textes) : ${error}` }));
    return null;
  }
}
