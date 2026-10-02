import type { AuthedUser, Env } from "./types";

// Fiches publiques des sources (voir migrations/016-source-profiles.sql). Seules les sources actives et publiques
// sont exposées. Les comptages viennent de la même base que les AO, donc une simple jointure suffit.
// Abonnés et totaux de vues/téléchargements : sous-requêtes (quelques sources seulement ; à réévaluer si elles se
// comptent par centaines).
const PROFILE_FIELDS = `s.id, s.slug, s.name, s.description, s.url, s.accent_color, s.initials, s.managed_by,
  s.verified, s.logo_url, s.last_success_at, COALESCE(t.n, 0) AS tender_count, t.latest AS latest_at,
  (SELECT COUNT(*) FROM source_follows f WHERE f.source_id = s.id) AS follower_count,
  (SELECT COUNT(*) FROM tenders c WHERE c.source = s.id AND c.status = 'active' AND NOT ((c.deadline_at IS NULL AND (c.published_at IS NULL OR date(c.published_at) >= date('now', '-90 days'))) OR date(c.deadline_at) >= date('now'))) AS closed_count,
  (SELECT COUNT(*) FROM tender_events e JOIN tenders x ON x.id = e.tender_id WHERE x.source = s.id AND e.kind = 'view') AS total_views,
  (SELECT COUNT(*) FROM tender_events e JOIN tenders x ON x.id = e.tender_id WHERE x.source = s.id AND e.kind = 'download') AS total_downloads`;

// AO visibles (ouverts, règle des 90 jours) rattachés à chaque source : la sienne, et celles de ses doublons masqués (un même avis publié par
// plusieurs sources compte pour chacune, migration 048).
const visible = (a: string) => `${a}.status = 'active' AND ((${a}.deadline_at IS NULL AND (${a}.published_at IS NULL OR date(${a}.published_at) >= date('now', '-90 days'))) OR date(${a}.deadline_at) >= date('now'))`;
const TENDER_SOURCES = `SELECT x.id AS tender_id, x.source AS source, x.created_at AS created_at FROM tenders x WHERE ${visible("x")}
  UNION SELECT k.id, d.source, k.created_at FROM tenders d JOIN tenders k ON k.id = d.duplicate_of WHERE d.status = 'duplicate' AND d.source != k.source AND ${visible("k")}`;

const FROM_CLAUSE = `FROM sources s
  LEFT JOIN (SELECT source, COUNT(*) AS n, MAX(created_at) AS latest FROM (${TENDER_SOURCES}) GROUP BY source) t
    ON t.source = s.id
  WHERE s.active = 1 AND s.profile_public = 1 AND s.slug IS NOT NULL`;

type SourceRow = { id: string } & Record<string, unknown>;

async function withFollowing(env: Env, rows: SourceRow[], auth: AuthedUser | null): Promise<Array<SourceRow & { following?: boolean; new_count?: number }>> {
  if (!auth || rows.length === 0) return rows;
  const { results } = await env.DB.prepare(`SELECT source_id FROM source_follows WHERE user_id = ?`).bind(auth.userId).all<{ source_id: string }>();
  const followed = new Set(results.map((r) => r.source_id));
  // Nouveaux AO depuis la dernière consultation de la source (ou depuis l'abonnement si jamais consultée).
  const { results: fresh } = await env.DB.prepare(
    `SELECT f.source_id, COUNT(t.tender_id) AS n FROM source_follows f
       LEFT JOIN (${TENDER_SOURCES}) t ON t.source = f.source_id AND t.created_at > COALESCE(f.last_seen_at, f.created_at)
      WHERE f.user_id = ? GROUP BY f.source_id`
  )
    .bind(auth.userId)
    .all<{ source_id: string; n: number }>();
  const newCounts = new Map(fresh.map((r) => [r.source_id, r.n]));
  return rows.map((row) => ({ ...row, following: followed.has(row.id), new_count: newCounts.get(row.id) ?? 0 }));
}

export async function listSourceProfiles(env: Env, auth: AuthedUser | null = null): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} ${FROM_CLAUSE} ORDER BY tender_count DESC, s.name`).all<SourceRow>();
  return Response.json({ ok: true, sources: await withFollowing(env, results, auth) });
}

export async function getSourceProfile(env: Env, slug: string, auth: AuthedUser | null = null): Promise<Response> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  }
  const source = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} ${FROM_CLAUSE} AND s.slug = ?`).bind(slug).first<SourceRow>();
  if (!source) return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  const [withFlag] = await withFollowing(env, [source], auth);
  return Response.json({ ok: true, source: withFlag });
}

// Suivre / ne plus suivre : bascule, comme les favoris.
export async function toggleFollow(env: Env, auth: AuthedUser, slug: string): Promise<Response> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  }
  const source = await env.DB.prepare(`SELECT id FROM sources WHERE slug = ? AND active = 1 AND profile_public = 1`).bind(slug).first<{ id: string }>();
  if (!source) return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });

  const removed = await env.DB.prepare(`DELETE FROM source_follows WHERE user_id = ? AND source_id = ?`).bind(auth.userId, source.id).run();
  if ((removed.meta.changes ?? 0) > 0) return Response.json({ ok: true, following: false });
  await env.DB.prepare(`INSERT OR IGNORE INTO source_follows (user_id, source_id) VALUES (?, ?)`).bind(auth.userId, source.id).run();
  return Response.json({ ok: true, following: true });
}

export async function listFollowedSlugs(env: Env, auth: AuthedUser): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT s.slug FROM source_follows f JOIN sources s ON s.id = f.source_id WHERE f.user_id = ? AND s.slug IS NOT NULL`
  )
    .bind(auth.userId)
    .all<{ slug: string }>();
  return Response.json({ ok: true, slugs: results.map((r) => r.slug) });
}

// Marque la source comme consultée : le point « nouveaux AO » disparaît.
export async function markSourceSeen(env: Env, auth: AuthedUser, slug: string): Promise<Response> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  }
  await env.DB.prepare(
    `UPDATE source_follows SET last_seen_at = datetime('now')
      WHERE user_id = ? AND source_id = (SELECT id FROM sources WHERE slug = ?)`
  )
    .bind(auth.userId, slug)
    .run();
  return Response.json({ ok: true });
}

// Mes suivis (écran « Mes alertes ») : sources et acheteurs suivis, avec l'interrupteur « me prévenir » de chacun.
export async function listMyFollows(env: Env, auth: AuthedUser): Promise<Response> {
  const [sources, buyers] = await Promise.all([
    env.DB.prepare(`SELECT s.slug, s.name, f.notify FROM source_follows f JOIN sources s ON s.id = f.source_id WHERE f.user_id = ? AND s.slug IS NOT NULL ORDER BY s.name`)
      .bind(auth.userId)
      .all<{ slug: string; name: string; notify: number }>(),
    env.DB.prepare(`SELECT b.slug, b.name, f.notify FROM buyer_follows f JOIN buyers b ON b.id = f.buyer_id WHERE f.user_id = ? AND b.profile_public = 1 ORDER BY b.name`)
      .bind(auth.userId)
      .all<{ slug: string; name: string; notify: number }>(),
  ]);
  return Response.json({
    ok: true,
    sources: sources.results.map((r) => ({ slug: r.slug, name: r.name, notify: r.notify === 1 })),
    buyers: buyers.results.map((r) => ({ slug: r.slug, name: r.name, notify: r.notify === 1 })),
  });
}

export async function setFollowNotify(env: Env, auth: AuthedUser, kind: "source" | "buyer", slug: string, enabled: boolean): Promise<Response> {
  const sql =
    kind === "source"
      ? `UPDATE source_follows SET notify = ? WHERE user_id = ? AND source_id = (SELECT id FROM sources WHERE slug = ?)`
      : `UPDATE buyer_follows SET notify = ? WHERE user_id = ? AND buyer_id = (SELECT id FROM buyers WHERE slug = ?)`;
  await env.DB.prepare(sql).bind(enabled ? 1 : 0, auth.userId, slug).run();
  return Response.json({ ok: true, notify: enabled });
}
