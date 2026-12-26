import type { AuthedUser, Env, TenderRow } from "./types";
import { buildSearchQuery } from "./list";

const EXPORT_FIELDS = "id, reference, title, buyer, region, sector, market_type, procurement_type, published_at, deadline_at, budget_amount, budget_currency, source_url";
const MAX_EXPORT_ROWS = 5000;

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export async function exportTenders(env: Env, auth: AuthedUser, url: URL): Promise<Response> {
  // Nakry et Nimba (décision de Kevin du 26/12/2026) ; le compte gratuit n'exporte pas.
  if (auth.plan !== "pro" && auth.plan !== "entreprise") {
    return Response.json(
      { ok: false, error: { code: "plan_forbidden", message: "L'export CSV est réservé aux forfaits Nakry et Nimba" } },
      { status: 403 }
    );
  }

  const { where, bindings } = buildSearchQuery({
    q: url.searchParams.get("q"),
    sector: url.searchParams.get("sector"),
    region: url.searchParams.get("region"),
    marketType: url.searchParams.get("marketType"),
    procurementType: url.searchParams.get("procurementType"),
    page: 1,
    pageSize: MAX_EXPORT_ROWS,
  });

  const { results } = await env.DB.prepare(
    `SELECT ${EXPORT_FIELDS} FROM tenders WHERE ${where} ORDER BY published_at DESC LIMIT ?`
  )
    .bind(...bindings, MAX_EXPORT_ROWS)
    .all<Partial<TenderRow>>();

  const header = "id,reference,title,buyer,region,sector,market_type,procurement_type,published_at,deadline_at,budget_amount,budget_currency,source_url";
  const rows = results.map((t) =>
    [t.id, t.reference, t.title, t.buyer, t.region, t.sector, t.market_type, t.procurement_type, t.published_at, t.deadline_at, t.budget_amount, t.budget_currency, t.source_url]
      .map(csvEscape)
      .join(",")
  );
  // Marque UTF-8 en tête : sans elle, Excel affiche mal les accents.
  const csv = "\ufeff" + [header, ...rows].join("\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aomakity-tenders-${Date.now()}.csv"`,
    },
  });
}
