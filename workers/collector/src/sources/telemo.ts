import { fetchPage, postForm } from "../crawler";
import type { Env, Source } from "../types";
import { aliasKey, guessSector, initialsOf, parseAuthorities, parseAuthorityName, parsePlanRows, slugify, type PlanRow } from "./telemo-plan";

// Telemo (telemo.gov.gn) : plateforme officielle de l'État guinéen pour les marchés publics (lancée en novembre 2025, avec le Rwanda).
// Tranche 1 (01/10/2026) : les PLANS DE PASSATION publiés par chaque autorité contractante -> planned_procurements (page « À venir »).
// Ce ne sont pas des appels d'offres : ce sont des marchés prévus, avec des dates prévues (souvent déjà passées). Pages publiques, sans compte,
// sans filtre anti-robot (vérifié depuis un worker le 01/10/2026). Politesse : un seul passage par jour, 1,2 s entre deux requêtes, User-Agent AOMakity.
const BASE = "https://telemo.gov.gn";
const LIST_URL = `${BASE}/eb/bpp/selectPageProcurementPlan.do?isBack=&mode=&tabType=&peCd=&peName=&fiscYr=&recordCountPerPage=100`;
const DETAIL_URL = `${BASE}/eb/bpp/selectProcurementPlanDtl.do`;
const PAUSE_MS = 1200;
const MIN_HOURS_BETWEEN_RUNS = 20;
const BATCH = 50;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Une fiche acheteur par autorité : on réutilise l'existante si un alias correspond, sinon on crée un brouillon (profile_public = 0, à valider par Kevin).
async function resolveBuyer(env: Env, aliases: Map<string, string>, name: string): Promise<string> {
  const key = aliasKey(name);
  const known = aliases.get(key);
  if (known) return known;
  const slug = slugify(name);
  const id = `buyer_${slug}`;
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO buyers (id, slug, name, kind, accent_color, initials) VALUES (?, ?, ?, 'public', '#5C6BC0', ?)`).bind(id, slug, name, initialsOf(name)),
    env.DB.prepare(`INSERT OR IGNORE INTO buyer_aliases (alias, buyer_id) VALUES (?, ?)`).bind(name, id),
  ]);
  aliases.set(key, id);
  return id;
}

async function savePlan(env: Env, buyerName: string, buyerId: string, rows: PlanRow[], detailUrl: string): Promise<void> {
  const stmt = env.DB.prepare(
    `INSERT INTO planned_procurements
       (notice_id, buyer, object, procurement_type, sector, source_id, external_ref, method, deadline_at, award_at, sign_at, start_at, buyer_id, source_url, updated_at)
     VALUES (?, ?, ?, ?, ?, 'src_telemo', ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(source_id, external_ref) DO UPDATE SET
       buyer = excluded.buyer, object = excluded.object, procurement_type = excluded.procurement_type, sector = excluded.sector,
       method = excluded.method, deadline_at = excluded.deadline_at, award_at = excluded.award_at, sign_at = excluded.sign_at,
       start_at = excluded.start_at, buyer_id = excluded.buyer_id, source_url = excluded.source_url, updated_at = datetime('now')`
  );
  for (let i = 0; i < rows.length; i += BATCH) {
    await env.DB.batch(
      rows.slice(i, i + BATCH).map((r) =>
        stmt.bind(`telemo:${r.reference}`, buyerName, r.object, r.type, guessSector(r.object), r.reference, r.method, r.deadline, r.award, r.sign, r.start, buyerId, detailUrl)
      )
    );
  }
}

export async function collectTelemo(env: Env, source: Source): Promise<void> {
  // Les plans changent lentement : un passage par jour suffit (le cron tourne toutes les heures).
  if (source.last_success_at) {
    const last = Date.parse(`${source.last_success_at.replace(" ", "T")}Z`);
    if (Number.isFinite(last) && Date.now() - last < MIN_HOURS_BETWEEN_RUNS * 3600_000) return;
  }

  const list = await fetchPage(LIST_URL);
  const authorities = parseAuthorities(list.html);
  if (authorities.length === 0) throw new Error("Telemo : aucune autorité trouvée dans la liste des plans (page changée ?)");

  const { results: aliasRows } = await env.DB.prepare(`SELECT alias, buyer_id FROM buyer_aliases`).all<{ alias: string; buyer_id: string }>();
  const aliases = new Map(aliasRows.map((a) => [aliasKey(a.alias), a.buyer_id]));

  let saved = 0;
  let failed = 0;
  for (const authority of authorities) {
    try {
      const page = await postForm(DETAIL_URL, { fiscYr: authority.fiscYr, peCd: authority.peCd, currentPageNo: "1", searchConditions: "" });
      const name = parseAuthorityName(page.html);
      const rows = parsePlanRows(page.html);
      if (name && rows.length > 0) {
        const buyerId = await resolveBuyer(env, aliases, name);
        await savePlan(env, name, buyerId, rows, `${BASE}/eb/bpp/selectPageProcurementPlan.do?menuId=EB01010100&leftTopFlag=l`);
        saved += rows.length;
      }
    } catch (err) {
      failed++;
      console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `plan ${authority.peCd} : ${String(err)}` }));
    }
    await sleep(PAUSE_MS);
  }
  console.log(JSON.stringify({ level: "info", worker: "collector", source: source.id, message: `plans Telemo : ${authorities.length} autorités, ${saved} marchés enregistrés, ${failed} échecs` }));
  // Si tout a échoué, on le signale (last_error_at) plutôt que de marquer un succès.
  if (saved === 0) throw new Error("Telemo : aucun marché enregistré");
}
