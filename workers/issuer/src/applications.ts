// Dépôt des candidatures aux AO publiés sur AOMakity (28/12/2026, décisions de Kevin, docs/reprise.md).
//
// Règle centrale : les dossiers restent FERMÉS jusqu'à la date limite, pour tous les AO, sans option. Avant la date limite,
// l'émetteur ne reçoit que le nombre de dossiers déposés : ce worker refuse la liste et les fichiers (le site n'a rien à
// cacher, il ne reçoit rien). À la date limite, tout s'ouvre en même temps. Une date reportée garde les dossiers fermés
// jusqu'à la nouvelle date. Rien n'est chiffré : c'est un contrôle d'accès du serveur.
//
// Côté candidat : compte avec un forfait payant en cours, entreprise vérifiée (site + adresse du même domaine), pas sur
// un AO de sa propre organisation. Un emplacement par pièce demandée (PDF, 10 Mo au plus) ; dépôt refusé s'il manque une
// pièce obligatoire ; accusé de réception horodaté ; remplacement ou retrait possibles jusqu'à la date limite.
import { toMs } from "./aom";
import { fail, ok, text } from "./http";
import { orgOf } from "./orgs";
import { loadOwned } from "./tenders";
import { isTester } from "./testers";
import type { ApplicationFileRow, ApplicationRow, CompanyCard, Env, IssuerTenderRow, RequiredDoc, Viewer } from "./types";

export const MAX_PIECE_BYTES = 10 * 1024 * 1024; // 10 Mo par pièce
const FEED_ID = /^src_aomakity_([0-9a-f]{16})$/;

function requiredDocs(t: IssuerTenderRow): RequiredDoc[] {
  try {
    const list = JSON.parse(t.required_docs);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Dossiers ouverts à l'émetteur : AO publié ou clôturé, date limite passée. Un AO annulé ne s'ouvre jamais.
export function isOpen(t: IssuerTenderRow, now = Date.now()): boolean {
  return (t.status === "published" || t.status === "closed") && !!t.deadline_at && now >= toMs(t.deadline_at);
}

// Dépôt, remplacement et retrait possibles : AO publié (ni clôturé ni annulé) et date limite pas encore passée.
export function isAccepting(t: IssuerTenderRow, now = Date.now()): boolean {
  return t.status === "published" && !!t.deadline_at && now < toMs(t.deadline_at);
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Cloche, appareil et email par le worker notification, à travers sa file (notification-queue) : aucun secret à partager,
// et un envoi raté est réessayé tout seul. false = le message n'a pas pu être mis dans la file.
export async function notify(env: Env, userId: string, title: string, body: string, url: string): Promise<boolean> {
  try {
    await env.NOTIFICATION_QUEUE.send({ notice: { userId, title, body, url, email: true } });
    return true;
  } catch (err) {
    console.log(JSON.stringify({ level: "warn", worker: "issuer", message: `notification-queue : ${String(err)}` }));
    return false;
  }
}

// « AAAA-MM-JJ HH:MM[:SS] » (UTC = heure de Conakry) → « 28/12/2026 à 14 h 05 ».
function frDateTime(value: string): string {
  const [date = "", time = "00:00"] = value.split(" ");
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y} à ${time.slice(0, 5).replace(":", " h ")}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Côté candidat : /issuer/apply/<id du fil>[/…]. L'identifiant est celui de la carte du fil (src_aomakity_<16 hex>).

interface BidderContext {
  tender: IssuerTenderRow;
  orgName: string;
  docs: RequiredDoc[];
  reasons: string[]; // vide = le compte peut déposer : plan, company, own, demo
}

async function loadForBidder(env: Env, viewer: Viewer, feedId: string): Promise<{ ok: true; ctx: BidderContext } | { ok: false; response: Response }> {
  const m = FEED_ID.exec(feedId);
  if (!m) return { ok: false, response: fail(404, "not_found", "Appel d'offres introuvable.") };
  const tender = await env.DB.prepare(`SELECT t.*, o.name AS org_name FROM issuer_tenders t JOIN issuer_orgs o ON o.id = t.org_id WHERE t.id = ? AND t.status <> 'draft'`)
    .bind(m[1])
    .first<IssuerTenderRow & { org_name: string }>();
  if (!tender) return { ok: false, response: fail(404, "not_found", "Appel d'offres introuvable.") };

  // AO d'essai ou de démonstration : seuls les comptes de test déposent. « demo » est alors la seule raison donnée, pour ne
  // jamais pousser quelqu'un à payer un forfait ou à vérifier son entreprise pour un marché qui n'est pas réel.
  const feed = await env.TENDERS_DB.prepare(`SELECT status FROM tenders WHERE id = ?`).bind(feedId).first<{ status: string }>();
  if (feed?.status === "test" && !(await isTester(env.TENDERS_DB, viewer.userId))) {
    return { ok: true, ctx: { tender, orgName: tender.org_name, docs: requiredDocs(tender), reasons: ["demo"] } };
  }

  const reasons: string[] = [];
  if (viewer.plan === "free") reasons.push("plan");
  if (!viewer.companyVerified || !viewer.companyId) reasons.push("company");
  const myOrg = await orgOf(env, viewer.userId);
  if (myOrg && myOrg.id === tender.org_id) reasons.push("own");
  return { ok: true, ctx: { tender, orgName: tender.org_name, docs: requiredDocs(tender), reasons } };
}

// Refus commun au dépôt et au remplacement.
function refuseWrite(ctx: BidderContext): Response | null {
  if (ctx.reasons.includes("demo")) return fail(403, "demo_tender", "C'est une démonstration : ce marché n'est pas réel, aucun dossier n'est à déposer.");
  if (ctx.reasons.includes("own")) return fail(403, "own_tender", "Tu ne peux pas répondre à un appel d'offres de ta propre organisation.");
  if (ctx.reasons.includes("plan")) return fail(403, "plan_required", "Il faut un forfait en cours pour déposer un dossier.");
  if (ctx.reasons.includes("company")) return fail(403, "company_not_verified", "Vérifie d'abord ton entreprise dans « Mon entreprise ».");
  if (!isAccepting(ctx.tender)) return fail(409, "deadline_passed", "La date limite est passée : le dépôt est fermé.");
  return null;
}

// Retirer une pièce ou son dossier reste possible sans forfait (il a pu expirer depuis le dépôt) : seule l'heure compte.
function refuseRemoval(ctx: BidderContext): Response | null {
  return isAccepting(ctx.tender) ? null : fail(409, "deadline_passed", "La date limite est passée : le dépôt est fermé.");
}

async function myApplication(env: Env, viewer: Viewer, tenderId: string): Promise<ApplicationRow | null> {
  if (!viewer.companyId) return null;
  return env.DB.prepare(`SELECT * FROM issuer_applications WHERE tender_id = ? AND company_id = ?`).bind(tenderId, viewer.companyId).first<ApplicationRow>();
}

async function filesOf(env: Env, applicationId: string): Promise<ApplicationFileRow[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM issuer_application_files WHERE application_id = ? ORDER BY doc_index`).bind(applicationId).all<ApplicationFileRow>();
  return results;
}

function fileView(f: ApplicationFileRow) {
  return { index: f.doc_index, label: f.label, name: f.file_name, size: f.file_size, sha256: f.sha256, uploadedAt: f.uploaded_at };
}

async function bidderView(env: Env, viewer: Viewer, ctx: BidderContext) {
  const app = await myApplication(env, viewer, ctx.tender.id);
  const files = app && app.status !== "withdrawn" ? await filesOf(env, app.id) : [];
  const present = new Set(files.map((f) => f.doc_index));
  return {
    tender: {
      id: ctx.tender.tender_id,
      title: ctx.tender.title,
      reference: ctx.tender.reference,
      orgName: ctx.orgName,
      deadlineAt: ctx.tender.deadline_at,
      status: ctx.tender.status,
      requiredDocs: ctx.docs,
      accepting: isAccepting(ctx.tender),
    },
    reasons: ctx.reasons,
    maxBytes: MAX_PIECE_BYTES,
    application: app && app.status !== "withdrawn"
      ? {
          status: app.status,
          receiptNo: app.status === "submitted" ? app.receipt_no : null,
          submittedAt: app.status === "submitted" ? app.submitted_at : null,
          files: files.map(fileView),
          missing: ctx.docs.flatMap((d, i) => (d.required && !present.has(i) ? [i] : [])),
        }
      : null,
  };
}

// GET /issuer/apply : mes dossiers (onglet « AO suivis » et panneau « À faire », 02/01/2027). Un dossier déposé reste visible
// après la date limite ; un brouillon jamais déposé disparaît quand le dépôt ferme.
export async function listMyApplications(env: Env, viewer: Viewer): Promise<Response> {
  if (!viewer.companyId) return ok({ applications: [] });
  const [{ results }, { results: files }] = await Promise.all([
    env.DB.prepare(
      `SELECT a.id AS application_id, a.status AS application_status, a.submitted_at, o.name AS org_name, t.*
       FROM issuer_applications a JOIN issuer_tenders t ON t.id = a.tender_id JOIN issuer_orgs o ON o.id = t.org_id
       WHERE a.company_id = ? AND a.status IN ('draft', 'submitted') AND t.status <> 'draft' ORDER BY t.deadline_at DESC LIMIT 50`,
    )
      .bind(viewer.companyId)
      .all<IssuerTenderRow & { application_id: string; application_status: "draft" | "submitted"; submitted_at: string | null; org_name: string }>(),
    env.DB.prepare(`SELECT f.application_id, f.doc_index FROM issuer_application_files f JOIN issuer_applications a ON a.id = f.application_id WHERE a.company_id = ?`)
      .bind(viewer.companyId)
      .all<{ application_id: string; doc_index: number }>(),
  ]);
  const applications = results
    .filter((row) => row.application_status === "submitted" || isAccepting(row))
    .map((row) => {
      const present = new Set(files.filter((f) => f.application_id === row.application_id).map((f) => f.doc_index));
      const required = requiredDocs(row).flatMap((d, i) => (d.required ? [i] : []));
      return {
        tenderId: row.tender_id,
        title: row.title,
        orgName: row.org_name,
        hasImage: !!row.image_key,
        deadlineAt: row.deadline_at,
        status: row.application_status,
        state: row.status === "cancelled" ? "cancelled" : isOpen(row) ? "opened" : isAccepting(row) ? "accepting" : "closed",
        submittedAt: row.application_status === "submitted" ? row.submitted_at : null,
        provided: required.filter((i) => present.has(i)).length,
        required: required.length,
      };
    });
  return ok({ applications });
}

export async function getMyApplication(env: Env, viewer: Viewer, feedId: string): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  return ok(await bidderView(env, viewer, loaded.ctx));
}

// Crée le dossier au premier envoi de pièce (ou reprend un dossier retiré). Un dossier par entreprise et par AO.
async function ensureApplication(env: Env, viewer: Viewer, tenderId: string): Promise<ApplicationRow> {
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  await env.DB.prepare(
    `INSERT INTO issuer_applications (id, tender_id, user_id, company_id, company_name, company_info) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (tender_id, company_id) DO UPDATE SET
       status = CASE WHEN status = 'withdrawn' THEN 'draft' ELSE status END,
       user_id = excluded.user_id, company_name = excluded.company_name, company_info = excluded.company_info, updated_at = datetime('now')`
  )
    .bind(id, tenderId, viewer.userId, viewer.companyId, viewer.companyName ?? "Entreprise sans nom", JSON.stringify(viewer.companyCard))
    .run();
  return (await myApplication(env, viewer, tenderId))!;
}

// PUT /issuer/apply/:feedId/docs/:index : pièce en PDF, envoyée telle quelle dans le corps (?name= nom du fichier).
// Dans un dossier déjà déposé, la pièce est remplacée et l'accusé de réception est réhorodaté.
export async function putPiece(request: Request, env: Env, viewer: Viewer, feedId: string, index: number): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  const { ctx } = loaded;
  const refused = refuseWrite(ctx);
  if (refused) return refused;
  const doc = ctx.docs[index];
  if (!doc) return fail(404, "no_slot", "Cette pièce n'est pas demandée.");

  if (Number(request.headers.get("Content-Length") ?? "0") > MAX_PIECE_BYTES) return fail(413, "too_large", "La pièce dépasse 10 Mo.");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return fail(400, "empty", "Fichier vide.");
  if (bytes.byteLength > MAX_PIECE_BYTES) return fail(413, "too_large", "La pièce dépasse 10 Mo.");
  if (String.fromCharCode(...new Uint8Array(bytes.slice(0, 5))) !== "%PDF-") return fail(415, "not_pdf", "Seuls les fichiers PDF sont acceptés.");
  const name = (text(new URL(request.url).searchParams.get("name"), 120) ?? "piece.pdf").replace(/[^\p{L}\p{N} ._()-]/gu, "_");

  const app = await ensureApplication(env, viewer, ctx.tender.id);
  const hash = await sha256Hex(bytes);
  const key = `candidatures/${ctx.tender.id}/${app.id}/${index}-${crypto.randomUUID().slice(0, 8)}.pdf`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: "application/pdf" }, customMetadata: { uploadedBy: viewer.userId, sha256: hash } });

  // Deuxième contrôle de l'heure, après l'envoi du fichier (un gros fichier commencé juste avant la date limite) : ce qui
  // arrive après la date limite n'est pas enregistré.
  if (!isAccepting(ctx.tender)) {
    await env.FILES.delete(key);
    return fail(409, "deadline_passed", "La date limite est passée : le dépôt est fermé.");
  }
  const previous = await env.DB.prepare(`SELECT file_key FROM issuer_application_files WHERE application_id = ? AND doc_index = ?`)
    .bind(app.id, index)
    .first<{ file_key: string }>();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO issuer_application_files (application_id, doc_index, label, file_key, file_name, file_size, sha256) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (application_id, doc_index) DO UPDATE SET label = excluded.label, file_key = excluded.file_key, file_name = excluded.file_name,
         file_size = excluded.file_size, sha256 = excluded.sha256, uploaded_at = datetime('now')`
    ).bind(app.id, index, doc.label, key, name, bytes.byteLength, hash),
    env.DB.prepare(
      `UPDATE issuer_applications SET submitted_at = CASE WHEN status = 'submitted' THEN datetime('now') ELSE submitted_at END, updated_at = datetime('now') WHERE id = ?`
    ).bind(app.id),
  ]);
  if (previous && previous.file_key !== key) await env.FILES.delete(previous.file_key);
  return ok(await bidderView(env, viewer, ctx));
}

// DELETE /issuer/apply/:feedId/docs/:index : retire une pièce. Dans un dossier déposé, une pièce obligatoire se remplace
// mais ne se retire pas (le dossier resterait incomplet).
export async function deletePiece(env: Env, viewer: Viewer, feedId: string, index: number): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  const { ctx } = loaded;
  const refused = refuseRemoval(ctx);
  if (refused) return refused;
  const app = await myApplication(env, viewer, ctx.tender.id);
  if (!app || app.status === "withdrawn") return fail(404, "no_application", "Aucun dossier.");
  if (app.status === "submitted" && ctx.docs[index]?.required) {
    return fail(409, "required_piece", "Cette pièce est obligatoire : remplace-la plutôt que de la retirer.");
  }
  const file = await env.DB.prepare(`SELECT file_key FROM issuer_application_files WHERE application_id = ? AND doc_index = ?`).bind(app.id, index).first<{ file_key: string }>();
  if (!file) return fail(404, "no_piece", "Pièce introuvable.");
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM issuer_application_files WHERE application_id = ? AND doc_index = ?`).bind(app.id, index),
    env.DB.prepare(
      `UPDATE issuer_applications SET submitted_at = CASE WHEN status = 'submitted' THEN datetime('now') ELSE submitted_at END, updated_at = datetime('now') WHERE id = ?`
    ).bind(app.id),
  ]);
  await env.FILES.delete(file.file_key);
  return ok(await bidderView(env, viewer, ctx));
}

// POST /issuer/apply/:feedId/submit : dépôt du dossier. Refusé s'il manque une pièce obligatoire. Accusé de réception :
// numéro (attribué au premier dépôt, gardé ensuite) et heure du serveur.
export async function submitApplication(env: Env, viewer: Viewer, feedId: string, ctxWait: ExecutionContext): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  const { ctx } = loaded;
  const refused = refuseWrite(ctx);
  if (refused) return refused;
  const app = await myApplication(env, viewer, ctx.tender.id);
  if (!app || app.status === "withdrawn") return fail(400, "incomplete", "Ajoute d'abord les pièces demandées.", { missing: ctx.docs.flatMap((d, i) => (d.required ? [i] : [])) });
  const present = new Set((await filesOf(env, app.id)).map((f) => f.doc_index));
  const missing = ctx.docs.flatMap((d, i) => (d.required && !present.has(i) ? [i] : []));
  if (missing.length) return fail(400, "incomplete", "Il manque des pièces obligatoires.", { missing });

  const receipt = `AOM-C-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  await env.DB.prepare(
    `UPDATE issuer_applications SET status = 'submitted', submitted_at = datetime('now'), receipt_no = COALESCE(receipt_no, ?), company_name = ?, company_info = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(receipt, viewer.companyName ?? app.company_name, JSON.stringify(viewer.companyCard), app.id)
    .run();
  const view = await bidderView(env, viewer, ctx);
  if (view.application?.receiptNo && view.application.submittedAt) {
    const body = `« ${ctx.tender.title.slice(0, 200)} » : accusé de réception ${view.application.receiptNo}, le ${frDateTime(view.application.submittedAt)} (heure de Conakry).`;
    ctxWait.waitUntil(notify(env, viewer.userId, "Dossier déposé", body, `/app/candidature/${ctx.tender.tender_id}`));
  }
  return ok(view);
}

// POST /issuer/apply/:feedId/withdraw : le candidat retire son dossier avant la date limite. Les fichiers sont supprimés.
export async function withdrawApplication(env: Env, viewer: Viewer, feedId: string): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  const { ctx } = loaded;
  const refused = refuseRemoval(ctx);
  if (refused) return refused;
  const app = await myApplication(env, viewer, ctx.tender.id);
  if (!app || app.status === "withdrawn") return fail(404, "no_application", "Aucun dossier à retirer.");
  const files = await filesOf(env, app.id);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM issuer_application_files WHERE application_id = ?`).bind(app.id),
    env.DB.prepare(`UPDATE issuer_applications SET status = 'withdrawn', submitted_at = NULL, updated_at = datetime('now') WHERE id = ?`).bind(app.id),
  ]);
  for (const f of files) await env.FILES.delete(f.file_key);
  return ok(await bidderView(env, viewer, ctx));
}

// GET /issuer/apply/:feedId/docs/:index : le candidat relit sa propre pièce.
export async function getMyPiece(env: Env, viewer: Viewer, feedId: string, index: number): Promise<Response> {
  const loaded = await loadForBidder(env, viewer, feedId);
  if (!loaded.ok) return loaded.response;
  const app = await myApplication(env, viewer, loaded.ctx.tender.id);
  if (!app || app.status === "withdrawn") return fail(404, "no_piece", "Pièce introuvable.");
  return servePiece(env, app.id, index);
}

async function servePiece(env: Env, applicationId: string, index: number): Promise<Response> {
  const file = await env.DB.prepare(`SELECT * FROM issuer_application_files WHERE application_id = ? AND doc_index = ?`).bind(applicationId, index).first<ApplicationFileRow>();
  const object = file ? await env.FILES.get(file.file_key) : null;
  if (!file || !object) return fail(404, "no_piece", "Pièce introuvable.");
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${file.file_name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Côté émetteur : /issuer/tenders/:id/applications[/…], sur ses propres AO seulement (loadOwned).

// GET /issuer/tenders/:id/applications. Avant la date limite : le nombre de dossiers déposés, rien d'autre.
export async function listApplications(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const t = loaded.tender;
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM issuer_applications WHERE tender_id = ? AND status = 'submitted'`).bind(id).first<{ n: number }>();
  if (!isOpen(t)) return ok({ sealed: true, count: count?.n ?? 0, opensAt: t.status === "cancelled" ? null : t.deadline_at, applications: [] });

  const { results: apps } = await env.DB.prepare(`SELECT * FROM issuer_applications WHERE tender_id = ? AND status = 'submitted' ORDER BY submitted_at, id`)
    .bind(id)
    .all<ApplicationRow>();
  const { results: files } = await env.DB.prepare(
    `SELECT f.* FROM issuer_application_files f JOIN issuer_applications a ON a.id = f.application_id
     WHERE a.tender_id = ? AND a.status = 'submitted' ORDER BY f.doc_index`
  )
    .bind(id)
    .all<ApplicationFileRow>();
  return ok({
    sealed: false,
    count: apps.length,
    opensAt: t.deadline_at,
    applications: apps.map((a) => ({
      id: a.id,
      companyName: a.company_name,
      company: a.company_info ? (JSON.parse(a.company_info) as CompanyCard | null) : null,
      receiptNo: a.receipt_no,
      submittedAt: a.submitted_at,
      files: files.filter((f) => f.application_id === a.id).map(fileView),
    })),
  });
}

// GET /issuer/tenders/:id/applications/:appId/docs/:index : refusé tant que la date limite n'est pas passée.
export async function getApplicationPiece(env: Env, viewer: Viewer, id: string, applicationId: string, index: number): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (!isOpen(loaded.tender)) return fail(403, "sealed", "Les dossiers restent fermés jusqu'à la date limite.");
  const app = await env.DB.prepare(`SELECT id FROM issuer_applications WHERE id = ? AND tender_id = ? AND status = 'submitted'`).bind(applicationId, id).first<{ id: string }>();
  if (!app) return fail(404, "not_found", "Dossier introuvable.");
  return servePiece(env, app.id, index);
}

// ---------------------------------------------------------------------------------------------------------------------
// Cron : prévient l'émetteur quand ses dossiers s'ouvrent (date limite passée depuis moins de 7 jours).
export async function notifyOpenings(env: Env): Promise<void> {
  const now = new Date();
  const stamp = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ");
  const { results } = await env.DB.prepare(
    `SELECT t.id, t.title, m.user_id,
       (SELECT COUNT(*) FROM issuer_applications a WHERE a.tender_id = t.id AND a.status = 'submitted') AS n
     FROM issuer_tenders t JOIN issuer_members m ON m.org_id = t.org_id
     WHERE t.status IN ('published', 'closed') AND t.opened_notified_at IS NULL AND t.deadline_at <= ? AND t.deadline_at > ?
     LIMIT 50`
  )
    .bind(stamp(now), stamp(new Date(now.getTime() - 7 * 86_400_000)))
    .all<{ id: string; title: string; user_id: string; n: number }>();
  for (const r of results) {
    const body = r.n === 0
      ? `« ${r.title.slice(0, 200)} » : aucun dossier déposé avant la date limite.`
      : `« ${r.title.slice(0, 200)} » : ${r.n} dossier${r.n > 1 ? "s" : ""} à examiner.`;
    if (await notify(env, r.user_id, "Candidatures ouvertes", body, `/app/emetteur/publications/${r.id}`)) {
      await env.DB.prepare(`UPDATE issuer_tenders SET opened_notified_at = datetime('now') WHERE id = ?`).bind(r.id).run();
    }
  }
}
