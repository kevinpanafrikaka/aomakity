import type { Env } from "./types";

// Fiches publiques des sources (voir migrations/016-source-profiles.sql). Seules les sources actives et publiques
// sont exposées. Les comptages viennent de la même base que les AO, donc une simple jointure suffit.
const PROFILE_FIELDS = `s.id, s.slug, s.name, s.description, s.url, s.accent_color, s.initials, s.managed_by,
  s.last_success_at, COALESCE(t.n, 0) AS tender_count, t.latest AS latest_at`;

const FROM_CLAUSE = `FROM sources s
  LEFT JOIN (SELECT source, COUNT(*) AS n, MAX(created_at) AS latest FROM tenders WHERE status = 'active' GROUP BY source) t
    ON t.source = s.id
  WHERE s.active = 1 AND s.profile_public = 1 AND s.slug IS NOT NULL`;

export async function listSourceProfiles(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} ${FROM_CLAUSE} ORDER BY tender_count DESC, s.name`).all();
  return Response.json({ ok: true, sources: results });
}

export async function getSourceProfile(env: Env, slug: string): Promise<Response> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) {
    return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  }
  const source = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} ${FROM_CLAUSE} AND s.slug = ?`).bind(slug).first();
  if (!source) return Response.json({ ok: false, error: { code: "not_found", message: "Source introuvable" } }, { status: 404 });
  return Response.json({ ok: true, source });
}
