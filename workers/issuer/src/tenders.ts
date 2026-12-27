import { fail, ok, readJson, text } from "./http";
import { PROCUREMENT_TYPES, REGIONS, SECTORS } from "./lists";
import { debit, expireOrg, MAX_PUBLICATION_DAYS, publicationDays, notEnough, quote, refund, toMs, tooLong, usableCredits } from "./credits";
import { orgOf } from "./orgs";
import { publishToFeed, updateFeedTender } from "./publish";
import type { Env, IssuerTenderRow, OrgRow, Viewer } from "./types";

const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10 Mo
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

interface TenderInput {
  title?: unknown;
  reference?: unknown;
  description?: unknown;
  procurementType?: unknown;
  sector?: unknown;
  region?: unknown;
  deadlineAt?: unknown;
  submission?: unknown;
  contactEmail?: unknown;
}

function view(t: IssuerTenderRow) {
  return {
    id: t.id,
    title: t.title,
    reference: t.reference,
    description: t.description,
    procurementType: t.procurement_type,
    sector: t.sector,
    region: t.region,
    deadlineAt: t.deadline_at,
    submission: t.submission,
    contactEmail: t.contact_email,
    document: t.doc_key ? { name: t.doc_name, size: t.doc_size } : null,
    status: t.status,
    tenderId: t.tender_id,
    publishedAt: t.published_at,
    creditsPaid: t.credits_paid,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

// Date limite saisie « AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM » (heure de Conakry = UTC), rangée « AAAA-MM-JJ HH:MM ».
// Sans heure : 23:59 (comme le compte à rebours des cartes).
export function parseDeadline(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h = "23", mi = "59"] = m;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:00Z`);
  if (Number.isNaN(date.getTime()) || date.getUTCDate() !== Number(d)) return null;
  return `${y}-${mo}-${d} ${h}:${mi}`;
}

function oneOf(value: unknown, list: string[]): string | null {
  return typeof value === "string" && list.includes(value) ? value : null;
}

// Contrôle de saisie. Un brouillon accepte des champs vides ; publish() exige ensuite les champs obligatoires.
function readFields(input: TenderInput): { ok: true; values: Record<string, string | null> } | { ok: false; response: Response } {
  const values: Record<string, string | null> = {};
  if (input.title !== undefined) {
    const title = text(input.title, 300);
    if (!title || title.length < 10) return { ok: false, response: fail(400, "invalid_title", "Le titre doit faire au moins 10 caractères.") };
    values.title = title;
  }
  if (input.reference !== undefined) values.reference = text(input.reference, 80);
  if (input.description !== undefined) values.description = text(input.description, 20000) ?? "";
  if (input.procurementType !== undefined) {
    const v = input.procurementType === null ? null : oneOf(input.procurementType, PROCUREMENT_TYPES);
    if (input.procurementType !== null && !v) return { ok: false, response: fail(400, "invalid_procurement_type", "Type de marché inconnu.") };
    values.procurement_type = v;
  }
  if (input.sector !== undefined) {
    const v = input.sector === null ? null : oneOf(input.sector, SECTORS);
    if (input.sector !== null && !v) return { ok: false, response: fail(400, "invalid_sector", "Secteur inconnu.") };
    values.sector = v;
  }
  if (input.region !== undefined) {
    const v = input.region === null ? null : oneOf(input.region, REGIONS);
    if (input.region !== null && !v) return { ok: false, response: fail(400, "invalid_region", "Région inconnue.") };
    values.region = v;
  }
  if (input.deadlineAt !== undefined) {
    const v = input.deadlineAt === null ? null : parseDeadline(input.deadlineAt);
    if (input.deadlineAt !== null && !v) return { ok: false, response: fail(400, "invalid_deadline", "Date limite invalide (format AAAA-MM-JJ ou AAAA-MM-JJTHH:MM).") };
    values.deadline_at = v;
  }
  if (input.submission !== undefined) values.submission = text(input.submission, 1500);
  if (input.contactEmail !== undefined) {
    const v = text(input.contactEmail, 254)?.toLowerCase() ?? null;
    if (v && !EMAIL.test(v)) return { ok: false, response: fail(400, "invalid_contact_email", "Adresse email de contact invalide.") };
    values.contact_email = v;
  }
  return { ok: true, values };
}

async function loadOwned(env: Env, viewer: Viewer, id: string): Promise<{ ok: true; tender: IssuerTenderRow; org: OrgRow; orgStatus: string; orgName: string; buyerId: string | null } | { ok: false; response: Response }> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return { ok: false, response: fail(404, "no_organisation", "Ce compte n'est rattaché à aucune organisation émettrice.") };
  const tender = await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE id = ? AND org_id = ?`).bind(id, org.id).first<IssuerTenderRow>();
  if (!tender) return { ok: false, response: fail(404, "not_found", "Appel d'offres introuvable.") };
  return { ok: true, tender, org, orgStatus: org.status, orgName: org.name, buyerId: org.buyer_id };
}

export async function listMyTenders(env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return ok({ tenders: [] });
  const { results } = await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE org_id = ? ORDER BY updated_at DESC LIMIT 200`)
    .bind(org.id)
    .all<IssuerTenderRow>();
  return ok({ tenders: results.map(view) });
}

export async function getMyTender(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  return ok({ tender: view(loaded.tender) });
}

// Nouveau brouillon. Possible dès la demande d'ouverture (organisation pas encore validée) : on prépare, on publiera après.
export async function createTender(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return fail(404, "no_organisation", "Crée d'abord ton organisation émettrice.");
  if (org.status === "suspended" || org.status === "rejected") return fail(403, "org_not_allowed", "Ton organisation ne peut pas préparer d'appel d'offres pour le moment.");
  const parsed = await readJson<TenderInput>(request);
  if (!parsed.ok) return parsed.response;
  if (parsed.data.title === undefined) return fail(400, "invalid_title", "Le titre est obligatoire.");
  const checked = readFields(parsed.data);
  if (!checked.ok) return checked.response;
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM issuer_tenders WHERE org_id = ? AND created_at >= datetime('now', '-1 day')`).bind(org.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 20) return fail(429, "too_many_tenders", "20 appels d'offres au plus par jour et par organisation.");

  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const v = checked.values;
  await env.DB.prepare(
    `INSERT INTO issuer_tenders (id, org_id, created_by, title, reference, description, procurement_type, sector, region, deadline_at, submission, contact_email)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, org.id, viewer.userId, v.title, v.reference ?? null, v.description ?? "", v.procurement_type ?? null, v.sector ?? null, v.region ?? null, v.deadline_at ?? null, v.submission ?? null, v.contact_email ?? null)
    .run();
  return getMyTender(env, viewer, id).then((r) => new Response(r.body, { status: 201, headers: r.headers }));
}

// Brouillon : tout se modifie. Publié : seuls la date limite (report, jamais avancée), le mode de dépôt et le contact,
// répercutés sur la carte du fil. Clôturé ou annulé : plus rien.
export async function updateTender(request: Request, env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const { tender } = loaded;
  const parsed = await readJson<TenderInput>(request);
  if (!parsed.ok) return parsed.response;
  const checked = readFields(parsed.data);
  if (!checked.ok) return checked.response;
  const values = checked.values;

  if (tender.status === "closed" || tender.status === "cancelled") return fail(409, "not_editable", "Cet appel d'offres est clôturé ou annulé.");
  if (tender.status === "published") {
    const allowed = ["deadline_at", "submission", "contact_email"];
    const refused = Object.keys(values).filter((k) => !allowed.includes(k));
    if (refused.length) return fail(409, "published_locked", "Après publication, seuls la date limite, le mode de dépôt et le contact se modifient. Pour le reste, annule et publie un nouvel avis.");
    if ("deadline_at" in values) {
      if (!values.deadline_at || (tender.deadline_at && values.deadline_at < tender.deadline_at)) {
        return fail(400, "deadline_backwards", "Une date limite publiée peut être reportée, pas avancée ni retirée.");
      }
    }
  }
  const entries = Object.entries(values);
  if (entries.length === 0) return ok({ tender: view(tender) });

  // Report d'un AO publié : on paie la différence entre les crédits de la nouvelle durée (comptée depuis la publication)
  // et ceux déjà payés. Le débit passe avant l'enregistrement ; si l'enregistrement échoue, les crédits sont rendus.
  let extraCredits = 0;
  if (tender.status === "published" && values.deadline_at && values.deadline_at !== tender.deadline_at && tender.published_at) {
    const q = quote(toMs(tender.published_at), values.deadline_at, tender.credits_paid);
    if (q.tooLong) return tooLong();
    if (q.toPay > 0) {
      await expireOrg(env, loaded.org.id);
      if (!(await debit(env, loaded.org.id, q.toPay, "extend", id))) {
        const fresh = await env.DB.prepare(`SELECT credits, credits_expire_at FROM issuer_orgs WHERE id = ?`).bind(loaded.org.id).first<OrgRow>();
        return notEnough(q.toPay, fresh ? usableCredits(fresh) : 0);
      }
      extraCredits = q.toPay;
      values.credits_paid = String(q.total);
    }
  }
  const keys = Object.keys(values);
  try {
    await env.DB.prepare(`UPDATE issuer_tenders SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...keys.map((k) => (k === "credits_paid" ? Number(values[k]) : values[k])), id)
      .run();
  } catch (err) {
    if (extraCredits) await refund(env, loaded.org.id, extraCredits, id, "report non enregistré");
    throw err;
  }
  const updated = (await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE id = ?`).bind(id).first<IssuerTenderRow>())!;
  if (updated.status === "published" && updated.tender_id) await updateFeedTender(env, updated, loaded.orgName);
  return ok({ tender: view(updated) });
}

// Document de l'avis (PDF seulement, 10 Mo au plus), envoyé tel quel dans le corps de la requête. Brouillon seulement.
export async function putDocument(request: Request, env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "published_locked", "Le document ne se change plus après publication.");
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_DOC_BYTES) return fail(413, "too_large", "Le document dépasse 10 Mo.");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return fail(400, "empty", "Document vide.");
  if (bytes.byteLength > MAX_DOC_BYTES) return fail(413, "too_large", "Le document dépasse 10 Mo.");
  if (String.fromCharCode(...new Uint8Array(bytes.slice(0, 5))) !== "%PDF-") return fail(415, "not_pdf", "Seuls les fichiers PDF sont acceptés.");
  const name = (text(new URL(request.url).searchParams.get("name"), 120) ?? "document.pdf").replace(/[^\p{L}\p{N} ._()-]/gu, "_");
  const key = `ao/${id}/document.pdf`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: "application/pdf" }, customMetadata: { uploadedBy: viewer.userId } });
  await env.DB.prepare(`UPDATE issuer_tenders SET doc_key = ?, doc_name = ?, doc_size = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(key, name, bytes.byteLength, id)
    .run();
  return ok({ document: { name, size: bytes.byteLength } });
}

export async function getDocument(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (!loaded.tender.doc_key) return fail(404, "no_document", "Aucun document.");
  const object = await env.FILES.get(loaded.tender.doc_key);
  if (!object) return fail(404, "no_document", "Document introuvable.");
  return new Response(object.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${(loaded.tender.doc_name ?? "document.pdf").replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function deleteDocument(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "published_locked", "Le document ne se retire plus après publication.");
  if (loaded.tender.doc_key) await env.FILES.delete(loaded.tender.doc_key);
  await env.DB.prepare(`UPDATE issuer_tenders SET doc_key = NULL, doc_name = NULL, doc_size = NULL, updated_at = datetime('now') WHERE id = ?`).bind(id).run();
  return ok();
}

export async function deleteDraft(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "not_draft", "Un avis publié ne se supprime pas : annule-le.");
  if (loaded.tender.doc_key) await env.FILES.delete(loaded.tender.doc_key);
  await env.DB.prepare(`DELETE FROM issuer_tenders WHERE id = ?`).bind(id).run();
  return ok();
}

// Ce qui manque pour publier (liste vide = publiable). Sert aussi au site pour guider la saisie.
export function missingForPublish(t: IssuerTenderRow, now = new Date()): string[] {
  const missing: string[] = [];
  if (!t.procurement_type) missing.push("procurementType");
  if (!t.sector) missing.push("sector");
  if (!t.region) missing.push("region");
  if (!t.submission || t.submission.length < 10) missing.push("submission");
  if (t.description.length < 80 && !t.doc_key) missing.push("descriptionOrDocument");
  if (!t.deadline_at) missing.push("deadlineAt");
  else {
    const deadline = new Date(t.deadline_at.replace(" ", "T") + ":00Z").getTime();
    if (deadline < now.getTime() + 24 * 3600 * 1000) missing.push("deadlineTooSoon");
    // Durée maximale d'une publication : MAX_PUBLICATION_DAYS (4 crédits), comptée à partir d'aujourd'hui.
    if (publicationDays(now.getTime(), t.deadline_at) > MAX_PUBLICATION_DAYS) missing.push("deadlineTooFar");
  }
  return missing;
}

export async function publishTender(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const { tender } = loaded;
  if (loaded.orgStatus !== "approved") return fail(403, "org_not_approved", "Vérifie d'abord ton entreprise dans « Mon entreprise » (site web et adresse email du même domaine).");
  if (tender.status !== "draft") return fail(409, "already_published", "Cet appel d'offres est déjà publié.");
  const missing = missingForPublish(tender);
  if (missing.length) return fail(400, "incomplete", "Il manque des informations avant de publier.", { missing });

  // Coût : 1 crédit par tranche de 15 jours entre maintenant et la date limite (quote). Débit d'abord : sans crédits, rien n'est publié.
  const q = quote(Date.now(), tender.deadline_at!, 0);
  if (q.tooLong) return tooLong();
  await expireOrg(env, loaded.org.id);
  if (!(await debit(env, loaded.org.id, q.total, "publish", id))) {
    const fresh = await env.DB.prepare(`SELECT credits, credits_expire_at FROM issuer_orgs WHERE id = ?`).bind(loaded.org.id).first<OrgRow>();
    return notEnough(q.total, fresh ? usableCredits(fresh) : 0);
  }

  // Réservation atomique : deux clics simultanés ne publient pas deux fois (le second rend ses crédits).
  const tenderId = `src_aomakity_${tender.id}`;
  const claim = await env.DB.prepare(
    `UPDATE issuer_tenders SET status = 'published', tender_id = ?, published_at = datetime('now'), credits_paid = ?, updated_at = datetime('now')
     WHERE id = ? AND status = 'draft'`
  )
    .bind(tenderId, q.total, id)
    .run();
  if (!claim.meta.changes) {
    await refund(env, loaded.org.id, q.total, id, "publication en double");
    return fail(409, "already_published", "Cet appel d'offres est déjà publié.");
  }
  const published = (await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE id = ?`).bind(id).first<IssuerTenderRow>())!;
  try {
    await publishToFeed(env, published, loaded.orgName, loaded.buyerId);
  } catch (err) {
    // Échec chez nous : retour au brouillon et crédits rendus, pour permettre un nouvel essai.
    await env.DB.prepare(`UPDATE issuer_tenders SET status = 'draft', tender_id = NULL, published_at = NULL, credits_paid = 0 WHERE id = ?`).bind(id).run();
    await refund(env, loaded.org.id, q.total, id, "publication échouée");
    console.log(JSON.stringify({ level: "error", worker: "issuer", tender: id, message: `publication : ${String(err)}` }));
    return fail(502, "publish_failed", "La publication a échoué. Tes crédits ont été rendus. Réessaie dans un instant.");
  }
  return ok({ tender: view(published), creditsUsed: q.total, url: `${env.FRONTEND_URL}/ao/${tenderId}` });
}

// Clôture (l'émetteur arrête l'appel avant ou après la date) ou annulation. La carte du fil disparaît (status du fil).
export async function endTender(env: Env, viewer: Viewer, id: string, status: "closed" | "cancelled"): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "published") return fail(409, "not_published", "Seul un appel d'offres publié peut être clôturé ou annulé.");
  await env.DB.prepare(`UPDATE issuer_tenders SET status = ?, updated_at = datetime('now') WHERE id = ?`).bind(status, id).run();
  const updated = (await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE id = ?`).bind(id).first<IssuerTenderRow>())!;
  await updateFeedTender(env, updated, loaded.orgName);
  return ok({ tender: view(updated) });
}

// GET /issuer/tenders/:id/quote?deadlineAt=… : crédits nécessaires pour publier (brouillon) ou reporter (publié) avec cette
// date limite, et solde disponible. Sert au site à afficher « Cette publication coûte 2 crédits » avant le clic.
export async function quoteTender(env: Env, viewer: Viewer, id: string, url: URL): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const { tender, org } = loaded;
  const deadline = parseDeadline(url.searchParams.get("deadlineAt")) ?? tender.deadline_at;
  if (!deadline) return fail(400, "invalid_deadline", "Indique une date limite.");
  const published = tender.status === "published" && tender.published_at;
  const q = quote(published ? toMs(tender.published_at!) : Date.now(), deadline, published ? tender.credits_paid : 0);
  return ok({ ...q, maxDays: MAX_PUBLICATION_DAYS, have: usableCredits(org) });
}
