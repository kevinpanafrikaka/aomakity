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
