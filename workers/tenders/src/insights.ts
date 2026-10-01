import type { Env } from "./types";

// Données tirées des avis écartés (30/09/2026, migration 023) : résultats d'attribution et marchés prévus.
const PAGE_SIZE = 20;

function page(url: URL): { page: number; offset: number } {
  const p = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  return { page: p, offset: (p - 1) * PAGE_SIZE };
}

function likeParam(url: URL): string | null {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  return q ? `%${q}%` : null;
}

// Résultats : marchés attribués (qui a gagné, chez quel acheteur, pour quel montant).
export async function listAwards(env: Env, url: URL): Promise<Response> {
  const { page: p, offset } = page(url);
  const conditions = ["a.winner IS NOT NULL"];
  const bindings: unknown[] = [];
  const q = likeParam(url);
  if (q) {
    conditions.push("(a.winner LIKE ? OR a.buyer LIKE ? OR a.object LIKE ?)");
    bindings.push(q, q, q);
  }
  const sector = url.searchParams.get("sector");
  if (sector) {
    conditions.push("a.sector = ?");
    bindings.push(sector);
  }
  const where = conditions.join(" AND ");
  const [rows, count] = await Promise.all([
    env.DB.prepare(
      `SELECT a.id, a.buyer, a.object, a.winner, a.amount, a.currency, a.awarded_at, a.provisional, a.sector, a.tender_id,
              t.source_url AS source_url, t.source AS source, t.published_at AS published_at
       FROM awards a JOIN tenders t ON t.id = a.notice_id
       WHERE ${where} ORDER BY COALESCE(a.awarded_at, t.published_at) DESC, a.id DESC LIMIT ? OFFSET ?`
    )
      .bind(...bindings, PAGE_SIZE, offset)
      .all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM awards a WHERE ${where}`).bind(...bindings).first<{ total: number }>(),
  ]);
  return Response.json({ ok: true, awards: rows.results, pagination: { page: p, pageSize: PAGE_SIZE, total: count?.total ?? 0 } });
}

// À venir : marchés que les acheteurs prévoient de lancer (plans de passation).
export async function listPlanned(env: Env, url: URL): Promise<Response> {
  const { page: p, offset } = page(url);
  const conditions = ["1 = 1"];
  const bindings: unknown[] = [];
  const q = likeParam(url);
  if (q) {
    conditions.push("(pp.object LIKE ? OR pp.buyer LIKE ?)");
    bindings.push(q, q);
  }
  const sector = url.searchParams.get("sector");
  if (sector) {
    conditions.push("pp.sector = ?");
    bindings.push(sector);
  }
  const type = url.searchParams.get("procurementType");
  if (type) {
    conditions.push("pp.procurement_type = ?");
    bindings.push(type);
  }
  // Les marchés dont la date limite prévue est dépassée sont masqués par défaut (comme les AO clôturés) ; includePast=1 les remontre.
  if (url.searchParams.get("includePast") !== "1") conditions.push("(pp.deadline_at IS NULL OR pp.deadline_at >= date('now'))");
  const where = conditions.join(" AND ");
  const [rows, count] = await Promise.all([
    env.DB.prepare(
      `SELECT pp.id, pp.buyer, pp.object, pp.procurement_type, pp.sector, pp.planned_period, pp.estimated_amount,
              pp.external_ref AS reference, pp.method, pp.deadline_at, pp.award_at, pp.sign_at, pp.start_at, pp.source_id,
              CASE WHEN b.profile_public = 1 THEN b.slug END AS buyer_slug
       FROM planned_procurements pp LEFT JOIN buyers b ON b.id = pp.buyer_id
       WHERE ${where}
       ORDER BY CASE WHEN pp.deadline_at >= date('now') THEN 0 WHEN pp.deadline_at IS NULL THEN 1 ELSE 2 END,
                CASE WHEN pp.deadline_at >= date('now') THEN pp.deadline_at END ASC, pp.deadline_at DESC, pp.id DESC
       LIMIT ? OFFSET ?`
    )
      .bind(...bindings, PAGE_SIZE, offset)
      .all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM planned_procurements pp WHERE ${where}`).bind(...bindings).first<{ total: number }>(),
  ]);
  return Response.json({ ok: true, planned: rows.results, pagination: { page: p, pageSize: PAGE_SIZE, total: count?.total ?? 0 } });
}
