import type { Env, SearchParams, TenderRow } from "./types";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const SELECT_FIELDS = `id, reference, title, description, summary, buyer, source, source_url, country, region, sector,
  market_type, procurement_type, published_at, deadline_at, budget_amount, budget_currency, pdf_url, status, enriched`;

function parseSearchParams(url: URL): SearchParams {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(url.searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE)) || DEFAULT_PAGE_SIZE));

  return {
    q: url.searchParams.get("q"),
    sector: url.searchParams.get("sector"),
    region: url.searchParams.get("region"),
    marketType: url.searchParams.get("marketType"),
    procurementType: url.searchParams.get("procurementType"),
    page,
    pageSize,
  };
}

export function buildSearchQuery(params: SearchParams): { where: string; bindings: unknown[] } {
  const conditions: string[] = ["status = 'active'"];
  const bindings: unknown[] = [];

  if (params.q) {
    conditions.push("(title LIKE ? OR description LIKE ? OR summary LIKE ?)");
    const pattern = `%${params.q}%`;
    bindings.push(pattern, pattern, pattern);
  }
  if (params.sector) {
    conditions.push("sector = ?");
    bindings.push(params.sector);
  }
  if (params.region) {
    // Les marchés à couverture nationale (region = 'National', posé par enrichment) concernent
    // toutes les régions — ils remontent donc aussi quand on filtre sur une région précise.
    conditions.push("(region = ? OR region = 'National')");
    bindings.push(params.region);
  }
  if (params.marketType) {
    conditions.push("market_type = ?");
    bindings.push(params.marketType);
  }
  if (params.procurementType) {
    conditions.push("procurement_type = ?");
    bindings.push(params.procurementType);
  }

  return { where: conditions.join(" AND "), bindings };
}

export async function listTenders(env: Env, url: URL): Promise<Response> {
  const params = parseSearchParams(url);
  const { where, bindings } = buildSearchQuery(params);
  const offset = (params.page - 1) * params.pageSize;

  const [rows, count] = await Promise.all([
    env.DB.prepare(
      `SELECT ${SELECT_FIELDS} FROM tenders WHERE ${where} ORDER BY published_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...bindings, params.pageSize, offset)
      .all<TenderRow>(),
    env.DB.prepare(`SELECT COUNT(*) as total FROM tenders WHERE ${where}`)
      .bind(...bindings)
      .first<{ total: number }>(),
  ]);

  return Response.json({
    ok: true,
    tenders: rows.results,
    pagination: { page: params.page, pageSize: params.pageSize, total: count?.total ?? 0 },
  });
}
