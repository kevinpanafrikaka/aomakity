import type { Env } from "./types";

const MAX_VALUES = 20;

function list(url: URL, name: string): string[] {
  return (url.searchParams.get(name) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0)
    .slice(0, MAX_VALUES);
}

// Nombre d'AO actifs correspondant à un profil : OU à l'intérieur d'une dimension, ET entre dimensions. Les AO
// nationaux (region = 'National') correspondent à toute région. Une dimension absente ne filtre pas. Sert à
// l'écran de fin du formulaire de profil (« N appels d'offres actifs correspondent à ton profil »).
export async function countMatching(env: Env, url: URL): Promise<Response> {
  const sectors = list(url, "sectors");
  const regions = list(url, "regions");
  const types = list(url, "procurementTypes");

  const conditions = ["status = 'active'", "enriched = 1", "((deadline_at IS NULL AND (published_at IS NULL OR date(published_at) >= date('now', '-90 days'))) OR date(deadline_at) >= date('now'))"];
  const bindings: string[] = [];
  const marks = (n: number) => Array(n).fill("?").join(",");

  if (sectors.length > 0) {
    conditions.push(`sector IN (${marks(sectors.length)})`);
    bindings.push(...sectors);
  }
  if (regions.length > 0) {
    conditions.push(`(region IN (${marks(regions.length)}) OR region = 'National')`);
    bindings.push(...regions);
  }
  if (types.length > 0) {
    conditions.push(`procurement_type IN (${marks(types.length)})`);
    bindings.push(...types);
  }

  const row = await env.DB.prepare(`SELECT COUNT(*) AS total FROM tenders WHERE ${conditions.join(" AND ")}`)
    .bind(...bindings)
    .first<{ total: number }>();
  return Response.json({ ok: true, total: row?.total ?? 0 });
}
