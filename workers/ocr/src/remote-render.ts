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
  const data = await response
    .json<{ ok: boolean; pages?: string[]; error?: { message: string } }>()
    .catch(() => null);
  if (!response.ok || !data?.ok || !data.pages?.length) {
    throw new Error(`Rendu distant : HTTP ${response.status} — ${data?.error?.message ?? "réponse invalide"}`);
  }
  return data.pages.map((page) => Buffer.from(page, "base64"));
}
