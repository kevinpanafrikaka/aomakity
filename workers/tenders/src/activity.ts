import type { Env } from "./types";
import { buildSearchQuery, parseSearchParams } from "./list";

// Arrivées des 7 derniers jours (aujourd'hui compris), avec les mêmes filtres que la liste (profil, secteur, région…).
// Alimente le petit graphique de la carte du haut de l'accueil. Les jours sans AO valent 0.
export async function recentActivity(env: Env, url: URL): Promise<Response> {
  const params = parseSearchParams(url);
  const { where, bindings } = buildSearchQuery({ ...params, sort: "recent", deadlineWithin: undefined, publishedWithin: undefined });

  const { results } = await env.DB.prepare(
    `SELECT date(published_at) AS day, COUNT(*) AS n FROM tenders
      WHERE ${where} AND date(published_at) >= date('now', '-6 days') AND date(published_at) <= date('now')
      GROUP BY day`
  )
    .bind(...bindings)
    .all<{ day: string; n: number }>();

  const counts = new Map(results.map((row) => [row.day, row.n]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, count: counts.get(date) ?? 0 };
  });
  return Response.json({ ok: true, days });
}
