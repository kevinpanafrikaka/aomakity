import type { Env } from "./types";

export async function getTenderPdf(env: Env, id: string): Promise<Response> {
  const tender = await env.DB.prepare(`SELECT pdf_url FROM tenders WHERE id = ?`).bind(id).first<{ pdf_url: string | null }>();

  if (!tender?.pdf_url) {
    return Response.json({ ok: false, error: { code: "not_found", message: "PDF introuvable" } }, { status: 404 });
  }

  // pdf_url stocke en réalité la clé R2 (pdfs/{source}/{id}.pdf), pas une URL externe —
  // voir extractor/src/store.ts, qui télécharge le PDF une fois pour toutes à la collecte.
  const object = await env.PDFS.get(tender.pdf_url);
  if (!object) {
    return Response.json({ ok: false, error: { code: "not_found", message: "PDF introuvable dans le stockage" } }, { status: 404 });
  }

  return new Response(object.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${id}.pdf"`,
    },
  });
}

// Pages d'une annonce publiée en images (224 Business) : GET /tenders/:id/images/:n, n à partir de 1. Publiques comme le
// PDF ; le contenu ne change jamais pour une clé donnée, donc cache long.
export async function getTenderImage(env: Env, id: string, n: string): Promise<Response> {
  const index = Number(n) - 1;
  const row = await env.DB.prepare(`SELECT image_keys FROM tenders WHERE id = ? AND status = 'active'`).bind(id).first<{ image_keys: string | null }>();
  let keys: string[] = [];
  try {
    keys = row?.image_keys ? (JSON.parse(row.image_keys) as string[]) : [];
  } catch {
    keys = [];
  }
  const key = Number.isInteger(index) && index >= 0 ? keys[index] : undefined;
  if (!key) return new Response("Introuvable", { status: 404 });
  const object = await env.PDFS.get(key);
  if (!object) return new Response("Introuvable", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
