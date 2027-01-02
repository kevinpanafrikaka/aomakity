import type { AuthedUser, Env, TenderRow } from "./types";
import { attachStats } from "./stats";
import { isDemo, isTester } from "./testers";

const SELECT_FIELDS = `(SELECT slug FROM buyers b WHERE b.id = tenders.buyer_id AND b.profile_public = 1) AS buyer_slug, id, reference, title, description, summary, summary_details, buyer, source, source_url, country, region, sector,
  market_type, procurement_type, published_at, deadline_at, budget_amount, budget_currency, pdf_url, status, enriched, display_title, issuer_card,
  (SELECT group_concat(DISTINCT d.source) FROM tenders d WHERE d.duplicate_of = tenders.id AND d.status = 'duplicate' AND d.source != tenders.source) AS also_sources`;

export async function getTenderDetail(env: Env, id: string, auth: AuthedUser | null = null): Promise<Response> {
  const tender = await env.DB.prepare(`SELECT ${SELECT_FIELDS} FROM tenders WHERE id = ?`).bind(id).first<TenderRow>();

  if (!tender || (tender.status === "test" && !isDemo(tender) && !(auth && (await isTester(env.DB, auth.userId))))) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Appel d'offres introuvable" } }, { status: 404 });
  }

  const [withStats] = await attachStats(env, [tender], auth);
  return Response.json({ ok: true, tender: withStats });
}
