import type { Env } from "./types";

// Renfort navigateur hébergé sur le compte Efficience Globale (workers/ocr-render-ef) : le quota Browser
// Rendering gratuit est par compte. Appelé quand le navigateur local de Makony refuse (429 ou quota du jour).
// Désactivé tant que REMOTE_RENDER_URL/SECRET ne sont pas posés.
const TIMEOUT_MS = 90_000;

export function remoteRenderConfigured(env: Env): boolean {
  return Boolean(env.REMOTE_RENDER_URL && env.REMOTE_RENDER_SECRET);
}

export async function renderPdfPagesRemote(env: Env, pdf: ArrayBuffer, maxPages: number): Promise<Buffer[]> {
  const response = await fetch(`${env.REMOTE_RENDER_URL}/render?max=${maxPages}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.REMOTE_RENDER_SECRET}`, "Content-Type": "application/pdf" },
    body: pdf,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Rendu distant : HTTP ${response.status} — ${(await response.text().catch(() => "")).slice(0, 200)}`);
  }
  const lengths = (response.headers.get("X-Page-Lengths") ?? "").split(",").map(Number).filter((n) => n > 0);
  const body = Buffer.from(await response.arrayBuffer());
  if (lengths.length === 0 || lengths.reduce((a, b) => a + b, 0) !== body.length) {
    throw new Error("Rendu distant : réponse invalide");
  }
  const pages: Buffer[] = [];
  let offset = 0;
  for (const length of lengths) {
    pages.push(body.subarray(offset, offset + length));
    offset += length;
  }
  return pages;
}
