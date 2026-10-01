import type { Env } from "./types";

// Vecteur de sens d'un AO (« AO similaires », 01/10/2026) : titre + secteur + type + début du résumé, envoyé au conteneur du worker ocr
// (route /embed, MiniLM multilingue 384 dimensions), puis stocké dans tender_embeddings (base64 Float32). Sans effet sur le reste du pipeline.
const SUMMARY_CHARS = 400;

function toBase64(vector: number[]): string {
  const bytes = new Uint8Array(new Float32Array(vector).buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x2000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x2000));
  return btoa(binary);
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function embedTender(env: Env, tenderId: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT title, display_title, sector, procurement_type, summary FROM tenders WHERE id = ?`)
    .bind(tenderId)
    .first<{ title: string; display_title: string | null; sector: string | null; procurement_type: string | null; summary: string | null }>();
  if (!row) return;
  const text = [row.display_title ?? row.title, row.sector, row.procurement_type, (row.summary ?? "").slice(0, SUMMARY_CHARS)].filter(Boolean).join(". ");
  const textHash = await hash(text);
  const saved = await env.DB.prepare(`SELECT text_hash FROM tender_embeddings WHERE tender_id = ?`).bind(tenderId).first<{ text_hash: string | null }>();
  if (saved?.text_hash === textHash) return;

  const response = await env.OCR.fetch("https://ocr/embed", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ texts: [text] }),
  });
  if (!response.ok) throw new Error(`embed HTTP ${response.status}`);
  const data = await response.json<{ ok: boolean; vectors?: number[][] }>();
  const vector = data.vectors?.[0];
  if (!data.ok || !vector || vector.length !== 384) throw new Error("embed : réponse invalide");
  await env.DB.prepare(
    `INSERT INTO tender_embeddings (tender_id, vector, text_hash, updated_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(tender_id) DO UPDATE SET vector = excluded.vector, text_hash = excluded.text_hash, updated_at = excluded.updated_at`
  )
    .bind(tenderId, toBase64(vector), textHash)
    .run();
}
