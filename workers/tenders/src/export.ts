import type { AuthedUser, Env, TenderRow } from "./types";
import { buildSearchQuery, parseSearchParams } from "./list";
import { isTester } from "./testers";
import { buildXlsx, type Cell, type Column } from "./xlsx";

const MAX_EXPORT_ROWS = 5000;
const APP_URL = "https://app.aomakity.com";

const COLUMNS: Column[] = [
  { title: "Appel d'offres", width: 52 },
  { title: "Lancé par", width: 30 },
  { title: "Date limite", width: 13 },
  { title: "Jours restants", width: 10 },
  { title: "Région", width: 14 },
  { title: "Secteur", width: 24 },
  { title: "Type", width: 14 },
  { title: "Résumé", width: 70 },
  { title: "Référence", width: 22 },
  { title: "Publié le", width: 13 },
  { title: "Dans mes favoris", width: 11 },
  { title: "Voir sur AOMakity", width: 17 },
  { title: "Annonce d'origine", width: 17 },
  // Colonnes vides, à remplir par l'entreprise.
  { title: "On répond ?", width: 13 },
  { title: "Responsable", width: 20 },
  { title: "Notes", width: 36 },
];

type Row = Pick<TenderRow, "id" | "reference" | "title" | "summary" | "buyer" | "source" | "region" | "sector" | "procurement_type" | "published_at" | "deadline_at" | "source_url"> & {
  display_title: string | null;
  saved: number;
};

const text = (value: string | null): Cell => ({ kind: "text", value });

// Fichier Excel du fil (« Excel », Nakry et Nimba) : mêmes filtres et même recherche que l'écran.
export async function exportTenders(env: Env, auth: AuthedUser, url: URL): Promise<Response> {
  // Nakry et Nimba (décision de Kevin du 26/12/2026) ; le compte gratuit n'exporte pas.
  if (auth.plan !== "pro" && auth.plan !== "entreprise") {
    return Response.json(
      { ok: false, error: { code: "plan_forbidden", message: "Le fichier Excel est réservé aux forfaits Nakry et Nimba" } },
      { status: 403 }
    );
  }

  const params = { ...parseSearchParams(url), userId: auth.userId, tester: await isTester(env.DB, auth.userId) };
  const { where, bindings } = buildSearchQuery(params);
  // Les plus urgents d'abord, puis les AO sans date limite, puis les clôturés ; « Plus récents » garde son ordre.
  const order =
    url.searchParams.get("sort") === "recent"
      ? "published_at DESC"
      : "CASE WHEN deadline_at IS NULL THEN 1 WHEN date(deadline_at) < date('now') THEN 2 ELSE 0 END, deadline_at ASC, published_at DESC";

  // status = 'active' : un AO de test ou de démonstration n'entre pas dans le fichier, où rien ne le signalerait.
  const { results } = await env.DB.prepare(
    `SELECT id, reference, title, display_title, summary, buyer, source, region, sector, procurement_type, published_at, deadline_at, source_url,
       EXISTS (SELECT 1 FROM favorites f WHERE f.tender_id = tenders.id AND f.user_id = ?) AS saved
     FROM tenders WHERE ${where} AND status = 'active' ORDER BY ${order} LIMIT ?`
  )
    .bind(auth.userId, ...bindings, MAX_EXPORT_ROWS)
    .all<Row>();

  const rows = results.map((t): Cell[] => [
    text(t.display_title || t.title),
    text(t.buyer),
    { kind: "date", value: t.deadline_at },
    { kind: "daysLeft", dateColumn: "C", value: t.deadline_at },
    text(t.region),
    text(t.sector),
    text(t.procurement_type),
    text(t.summary),
    text(t.reference),
    { kind: "date", value: t.published_at },
    text(t.saved ? "Oui" : null),
    { kind: "link", value: `${APP_URL}/ao/${t.id}`, label: "Ouvrir" },
    { kind: "link", value: t.source !== "src_aomakity" && /^https?:\/\//.test(t.source_url ?? "") ? t.source_url : null, label: "Annonce" },
    text(null),
    text(null),
    text(null),
  ]);

  return new Response(buildXlsx("Appels d'offres", COLUMNS, rows), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="aomakity-appels-d-offres.xlsx"`,
    },
  });
}
