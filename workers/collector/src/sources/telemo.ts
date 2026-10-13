import { fetchPage, postForm } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import { guessCity, nameKey, parseSupplierDetail, parseSupplierRows, regKey, registeredYear } from "./telemo-directory";
import { parseNoticeDetail, parseNoticeList, type NoticeRow } from "./telemo-notice";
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

// Tranche 2 (03/10/2026) : les vrais AVIS d'appel d'offres (page « Annonces » publique, /eb/bav/selectListAdvertisingListForGU.do). La liste est
// courte (1 avis le 01/10/2026) : une requête par passage horaire, puis la fiche de chaque avis nouveau (POST selectAdvertisingDtlInfo.do) et le PDF
// du dossier d'appel d'offres (/eb/common/fileIdDownload.do?fileId=…). Date limite et ouverture des plis sont officielles (elles priment sur l'IA).
const NOTICE_LIST_URL = `${BASE}/eb/bav/selectListAdvertisingListForGU.do`;
const NOTICE_DETAIL_URL = `${BASE}/eb/bav/selectAdvertisingDtlInfo.do`;
const MAX_NOTICES_PER_RUN = 20;
const NOTICE_PAGES = 5;

// Avis déjà collecté : on suit les changements de la liste (date limite prolongée, annulation). Même identifiant que celui de l'extractor.
async function refreshKnownNotice(env: Env, sourceId: string, itemId: string, row: NoticeRow): Promise<void> {
  const id = `${sourceId}_${itemId}`;
  if (/annul/i.test(row.status)) {
    await env.DB.prepare(`UPDATE tenders SET status = 'cancelled' WHERE id = ? AND status = 'active'`).bind(id).run();
    return;
  }
  const day = row.deadlineAt ? row.deadlineAt.slice(0, 10) : null;
  if (!day) return;
  await env.DB.prepare(`UPDATE tenders SET deadline_at = ? WHERE id = ? AND (deadline_at IS NULL OR deadline_at <> ?)`).bind(day, id, day).run();
}

async function collectNotices(env: Env, source: Source): Promise<void> {
  let opened = 0;
  for (let page = 1; page <= NOTICE_PAGES; page++) {
    const list = await postForm(NOTICE_LIST_URL, { currentPageNo: String(page), recordCountPerPage: "50", searchConditions: "" });
    const rows = parseNoticeList(list.html);
    if (rows.length === 0) return;
    for (const row of rows) {
      if (/annul|infructueux|sans soumissionnaire/i.test(row.status)) continue; // avis sans suite : rien à proposer
      const itemId = row.internalId.replace(/[^A-Za-z0-9]+/g, "-");
      if (await isAlreadyCollected(env, source.id, itemId)) continue;
      if (opened >= MAX_NOTICES_PER_RUN) return; // repris au passage suivant
      opened++;
      const detail = parseNoticeDetail((await postForm(NOTICE_DETAIL_URL, { tendReferNo: row.internalId, tendStageCd: row.stage, tendTypeCd: row.typeCd })).html);
      await sleep(PAUSE_MS);
      const raw = { ...row, ...detail, pdfUrl: detail.fileId ? `${BASE}/eb/common/fileIdDownload.do?fileId=${detail.fileId}` : null };
      await enqueueRawItem(env, source.id, source.name, itemId, "json", JSON.stringify(raw), "application/json; charset=utf-8", `${NOTICE_DETAIL_URL}?tendReferNo=${encodeURIComponent(row.internalId)}&tendStageCd=${row.stage}&tendTypeCd=${row.typeCd}`);
    }
    if (rows.length < 50) return;
  }
}

// Base nationale des entreprises (03/10/2026) : annuaire public des fournisseurs inscrits (1 412 le 03/10/2026, 50 par page). Une fois par semaine,
// 1,2 s entre deux pages. Alimente `company_registry` (non publique, migration 061) ; rapprochée ensuite des fiches `firms` (attributaires).
const SUPPLIER_URL = `${BASE}/um/usr/moveSupplierPublicList.do`;
const DIRECTORY_EVERY_HOURS = 24 * 7;
const SUPPLIER_PAGES_MAX = 80;

async function collectSupplierDirectory(env: Env, source: Source): Promise<void> {
  const marker = await env.RAW.head("raw/src_telemo/directory-last-run");
  if (marker && Date.now() - marker.uploaded.getTime() < DIRECTORY_EVERY_HOURS * 3600_000) return;
  const stmt = env.DB.prepare(
    `INSERT INTO company_registry (id, source, reg_number, reg_key, name, name_key, city, address, phone, registered_year, last_seen_at)
     VALUES (?, 'telemo', ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(source, reg_key) DO UPDATE SET reg_number = excluded.reg_number, name = excluded.name, name_key = excluded.name_key, city = excluded.city,
       address = excluded.address, phone = excluded.phone, registered_year = excluded.registered_year, last_seen_at = datetime('now')`
  );
  let saved = 0;
  for (let page = 1; page <= SUPPLIER_PAGES_MAX; page++) {
    const res = await postForm(SUPPLIER_URL, { menuId: "PT02030500", recordCountPerPage: "50", currentPageNo: String(page), searchConditions: "" });
    const rows = parseSupplierRows(res.html);
    if (rows.length === 0) break;
    await env.DB.batch(
      rows.map((r) => stmt.bind(`telemo:${regKey(r.regNumber)}`, r.regNumber, regKey(r.regNumber), r.name, nameKey(r.name), guessCity(r.address), r.address, r.phone, registeredYear(r.regNumber)))
    );
    saved += rows.length;
    if (rows.length < 50) break;
    await sleep(PAUSE_MS);
  }
  console.log(JSON.stringify({ level: "info", worker: "collector", source: source.id, message: `annuaire des fournisseurs Telemo : ${saved} entreprises enregistrées` }));
  if (saved > 0) await env.RAW.put("raw/src_telemo/directory-last-run", new Date().toISOString());
}

// Détail de chaque fournisseur (13/10/2026, décision de Kevin) : /um/usr/moveSupplierDetail.do?tin=<reg_number>
// donne NIF, forme juridique, date d'inscription réelle, capital social, nombre d'employés, pays, email, site
// web, boîte postale, téléphones, fax — jamais le représentant légal ni les comptes bancaires (voir telemo-directory.ts).
// Rattrapage des 1 412 entreprises déjà connues : 180 par passage horaire (1,2 s entre deux requêtes, comme
// partout ailleurs sur cette source) jusqu'à épuisement du retard, puis il ne reste que les nouvelles entreprises
// de l'annuaire hebdomadaire (quelques-unes par semaine) à chaque passage.
const DETAIL_URL_SUPPLIER = `${BASE}/um/usr/moveSupplierDetail.do`;
const DETAIL_BATCH = 180;

async function backfillSupplierDetails(env: Env, source: Source): Promise<void> {
  const { results: pending } = await env.DB.prepare(
    `SELECT id, reg_number FROM company_registry WHERE source = 'telemo' AND detail_fetched_at IS NULL LIMIT ?`
  )
    .bind(DETAIL_BATCH)
    .all<{ id: string; reg_number: string }>();
  if (pending.length === 0) return;

  let done = 0;
  for (const row of pending) {
    try {
      const page = await postForm(DETAIL_URL_SUPPLIER, { tin: row.reg_number, menuId: "PT02030500" });
      const d = parseSupplierDetail(page.html);
      await env.DB.prepare(
        `UPDATE company_registry SET nif = ?, legal_form = ?, country = ?, registered_at = ?, capital_text = ?,
           employees = ?, postal_box = ?, email = ?, website = ?, phone2 = ?, phone3 = ?, fax = ?,
           address = COALESCE(?, address), phone = COALESCE(?, phone), detail_fetched_at = datetime('now')
         WHERE id = ?`
      )
        .bind(d.nif, d.legalForm, d.country, d.registeredAt, d.capitalText, d.employees, d.postalBox, d.email,
          d.website, d.phone2, d.phone3, d.fax, d.address, d.phone, row.id)
        .run();
      done++;
    } catch (err) {
      console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `détail fournisseur Telemo ${row.reg_number} : ${String(err)}` }));
    }
    await sleep(PAUSE_MS);
  }
  console.log(JSON.stringify({ level: "info", worker: "collector", source: source.id, message: `détail des fournisseurs Telemo : ${done}/${pending.length} lus` }));
}

export async function collectTelemo(env: Env, source: Source): Promise<void> {
  // Les avis : à chaque passage horaire. Un échec ne doit pas bloquer les plans (ni l'inverse).
  let noticeError: unknown = null;
  try {
    await collectNotices(env, source);
  } catch (err) {
    noticeError = err;
    console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `avis Telemo : ${String(err)}` }));
  }

  // L'annuaire des fournisseurs (hebdomadaire) ne doit bloquer ni les avis ni les plans.
  try {
    await collectSupplierDirectory(env, source);
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `annuaire fournisseurs Telemo : ${String(err)}` }));
  }

  // Détail des fournisseurs : à chaque passage horaire, jusqu'à épuisement du rattrapage.
  try {
    await backfillSupplierDetails(env, source);
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `détail fournisseurs Telemo : ${String(err)}` }));
  }

  // Les plans changent lentement : un passage par jour suffit. Repère dans R2 (last_success_at bouge à chaque passage horaire des avis).
  const marker = await env.RAW.head("raw/src_telemo/plans-last-run");
  if (marker && Date.now() - marker.uploaded.getTime() < MIN_HOURS_BETWEEN_RUNS * 3600_000) {
    if (noticeError) throw noticeError;
    return;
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
  await env.RAW.put("raw/src_telemo/plans-last-run", new Date().toISOString());
}
