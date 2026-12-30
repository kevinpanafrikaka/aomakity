import type { AuthedUser, Env, TenderRow } from "./types";
import { attachStats } from "./stats";

const SELECT_FIELDS = `t.id, t.reference, t.title, t.description, t.summary, t.summary_details, t.buyer, t.source, t.source_url, t.country, t.region, t.sector,
  t.market_type, t.procurement_type, t.published_at, t.deadline_at, t.budget_amount, t.budget_currency, t.pdf_url, t.status, t.enriched, t.display_title, t.issuer_card,
  (SELECT slug FROM buyers b WHERE b.id = t.buyer_id AND b.profile_public = 1) AS buyer_slug,
  CASE WHEN t.image_keys IS NULL THEN 0 ELSE json_array_length(t.image_keys) END AS image_count, f.created_at AS saved_at,
  (SELECT group_concat(DISTINCT d.source) FROM tenders d WHERE d.duplicate_of = t.id AND d.status = 'duplicate' AND d.source != t.source) AS also_sources`;

export async function toggleFavorite(env: Env, auth: AuthedUser, tenderId: string): Promise<Response> {
  const tender = await env.DB.prepare(`SELECT id FROM tenders WHERE id = ?`).bind(tenderId).first();
  if (!tender) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Appel d'offres introuvable" } }, { status: 404 });
  }

  const existing = await env.DB.prepare(`SELECT id FROM favorites WHERE user_id = ? AND tender_id = ?`)
    .bind(auth.userId, tenderId)
    .first<{ id: string }>();

  if (existing) {
    await env.DB.prepare(`DELETE FROM favorites WHERE id = ?`).bind(existing.id).run();
    return Response.json({ ok: true, saved: false });
  }

  await env.DB.prepare(`INSERT INTO favorites (id, user_id, tender_id) VALUES (?, ?, ?)`)
    .bind(crypto.randomUUID(), auth.userId, tenderId)
    .run();
  return Response.json({ ok: true, saved: true });
}

export async function listFavorites(env: Env, auth: AuthedUser): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT ${SELECT_FIELDS} FROM favorites f JOIN tenders t ON t.id = f.tender_id WHERE f.user_id = ? ORDER BY f.created_at DESC`
  )
    .bind(auth.userId)
    .all<TenderRow>();

  return Response.json({ ok: true, tenders: await attachStats(env, results, auth) });
}
