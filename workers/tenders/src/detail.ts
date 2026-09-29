import type { Env, TenderRow } from "./types";

const SELECT_FIELDS = `id, reference, title, description, summary, buyer, source, source_url, country, region, sector,
  market_type, procurement_type, published_at, deadline_at, budget_amount, budget_currency, pdf_url, status, enriched`;

export async function getTenderDetail(env: Env, id: string): Promise<Response> {
  const tender = await env.DB.prepare(`SELECT ${SELECT_FIELDS} FROM tenders WHERE id = ?`).bind(id).first<TenderRow>();

  if (!tender) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Appel d'offres introuvable" } }, { status: 404 });
  }

  return Response.json({ ok: true, tender });
}
