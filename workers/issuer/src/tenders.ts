import { isTester } from "./testers";
import { ensurePage } from "./page";
import { fail, ok, readJson, text } from "./http";
import { PROCUREMENT_TYPES, REGIONS, SECTORS } from "./lists";
import { AOM_PER_SLICE, balance, debit, MAX_PUBLICATION_DAYS, publicationDays, quote, refund, toMs, tooLong } from "./aom";
import { isLandscape, MAX_IMAGE_BYTES, MIN_HEIGHT, MIN_WIDTH, readImage } from "./image";
import { orgOf } from "./orgs";
import { publishToFeed, updateFeedTender } from "./publish";
import type { Criteria, Env, IssuerTenderRow, OrgRow, RequiredDoc, Viewer } from "./types";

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
  requiredDocs?: unknown;
  criteria?: unknown;
}

const MAX_REQUIRED_DOCS = 20;
const MAX_REQUIREMENTS = 20;
const PRIORITIES = ["prix", "qualite", "equilibre"];

export function parseList<T>(json: string): T[] {
  try {
    const list = JSON.parse(json);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Pièces demandées aux candidats. null = liste invalide.
function readRequiredDocs(value: unknown): RequiredDoc[] | null {
  if (!Array.isArray(value) || value.length > MAX_REQUIRED_DOCS) return null;
  const docs: RequiredDoc[] = [];
  for (const item of value) {
    const label = text((item as RequiredDoc | null)?.label, 160);
    if (!label) return null;
    docs.push({ label, required: (item as RequiredDoc).required !== false });
  }
  return docs;
}

// Exigences : une phrase chacune, obligatoire ou « un plus », et ce qui compte le plus. null = saisie invalide.
function readCriteria(value: unknown): Criteria | null {
  const input = value as Partial<Criteria> | null;
  if (!input || !Array.isArray(input.items) || input.items.length > MAX_REQUIREMENTS) return null;
  const priority = input.priority ?? null;
  if (priority !== null && !PRIORITIES.includes(priority)) return null;
  const items: Criteria["items"] = [];
  for (const item of input.items) {
    const label = text(item?.label, 300);
    if (!label) return null;
    items.push({ label, required: item.required !== false });
  }
  return { priority, items };
}

export function parseCriteria(json: string): Criteria {
  try {
    return readCriteria(JSON.parse(json)) ?? { priority: null, items: [] };
  } catch {
    return { priority: null, items: [] };
  }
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
    // Version dans l'adresse : une image remplacée n'est pas servie depuis le cache du navigateur.
    image: t.image_key ? `/api/issuer/tenders/${t.id}/image?v=${t.image_key.replace(/^.*image-|\..*$/g, "")}` : null,
    requiredDocs: parseList<RequiredDoc>(t.required_docs),
    criteria: parseCriteria(t.criteria),
    missing: t.status === "draft" ? missingForPublish(t) : [],
    status: t.status,
    tenderId: t.tender_id,
    publishedAt: t.published_at,
    aomPaid: t.credits_paid * AOM_PER_SLICE, // credits_paid = tranches de 15 jours déjà payées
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
  if (input.requiredDocs !== undefined) {
    const docs = readRequiredDocs(input.requiredDocs);
    if (!docs) return { ok: false, response: fail(400, "invalid_required_docs", `Pièces demandées invalides (${MAX_REQUIRED_DOCS} au plus, chacune avec un nom).`) };
    values.required_docs = JSON.stringify(docs);
  }
  if (input.criteria !== undefined) {
    const criteria = readCriteria(input.criteria);
    if (!criteria) return { ok: false, response: fail(400, "invalid_criteria", `Exigences invalides (${MAX_REQUIREMENTS} au plus, une phrase de 300 caractères chacune).`) };
    values.criteria = JSON.stringify(criteria);
  }
  return { ok: true, values };
}

export async function loadOwned(env: Env, viewer: Viewer, id: string): Promise<{ ok: true; tender: IssuerTenderRow; org: OrgRow; orgStatus: string; orgName: string; buyerId: string | null } | { ok: false; response: Response }> {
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
  // Nombre de dossiers déposés, seule information visible avant la date limite (ni noms ni pièces).
  const { results: counts } = await env.DB.prepare(
    `SELECT a.tender_id, COUNT(*) AS n FROM issuer_applications a JOIN issuer_tenders t ON t.id = a.tender_id WHERE t.org_id = ? AND a.status = 'submitted' GROUP BY a.tender_id`
  )
    .bind(org.id)
    .all<{ tender_id: string; n: number }>();
  const byTender = new Map(counts.map((c) => [c.tender_id, c.n]));
  return ok({ tenders: results.map((t) => ({ ...view(t), applications: byTender.get(t.id) ?? 0 })) });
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
  // Décision de Kevin (29/12/2026) : un compte non vérifié ne crée pas d'AO, même en brouillon.
  if (!viewer.companyVerified) return fail(403, "company_not_verified", "Vérifie ton compte pour créer un appel d'offres.");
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
    `INSERT INTO issuer_tenders (id, org_id, created_by, title, reference, description, procurement_type, sector, region, deadline_at, submission, contact_email, required_docs, criteria)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, org.id, viewer.userId, v.title, v.reference ?? null, v.description ?? "", v.procurement_type ?? null, v.sector ?? null, v.region ?? null, v.deadline_at ?? null, v.submission ?? null, v.contact_email ?? null, v.required_docs ?? "[]", v.criteria ?? "[]")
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
    if ("deadline_at" in values && values.deadline_at !== tender.deadline_at) {
      // Date limite passée : les dossiers sont ouverts à l'émetteur. Reporter la date rouvrirait le dépôt à des candidats
      // qui pourraient profiter de ce qu'il a vu, et refermerait les dossiers : refusé (28/12/2026).
      if (tender.deadline_at && toMs(tender.deadline_at) <= Date.now()) {
        return fail(409, "deadline_passed", "La date limite est passée : elle ne peut plus être reportée.");
      }
      if (!values.deadline_at || (tender.deadline_at && values.deadline_at < tender.deadline_at)) {
        return fail(400, "deadline_backwards", "Une date limite publiée peut être reportée, pas avancée ni retirée.");
      }
    }
  }
  const entries = Object.entries(values);
  if (entries.length === 0) return ok({ tender: view(tender) });

  // Report d'un AO publié : on paie les tranches de 15 jours ajoutées (durée comptée depuis la publication). Le débit passe
  // avant l'enregistrement ; si l'enregistrement échoue, les AOM sont rendus.
  let extendRef: string | null = null;
  if (tender.status === "published" && values.deadline_at && values.deadline_at !== tender.deadline_at && tender.published_at) {
    const q = quote(toMs(tender.published_at), values.deadline_at, tender.credits_paid);
    if (q.tooLong) return tooLong();
    if (q.toPay > 0) {
      const paid = await debit(env, viewer.userId, q.toPay, "extend", tender.title);
      if (!paid.ok) return paid.response;
      extendRef = paid.ref;
      values.credits_paid = String(q.slices);
    }
  }
  const keys = Object.keys(values);
  try {
    // Report payé : l'écriture ne passe que si rien n'a changé depuis la lecture (deux reports envoyés en même temps ne
    // font payer qu'une fois).
    const saved = await env.DB.prepare(
      `UPDATE issuer_tenders SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now')
       WHERE id = ?${extendRef ? " AND status = 'published' AND credits_paid = ?" : ""}`
    )
      .bind(...keys.map((k) => (k === "credits_paid" ? Number(values[k]) : values[k])), id, ...(extendRef ? [tender.credits_paid] : []))
      .run();
    if (extendRef && !saved.meta.changes) {
      await refund(env, "extend", extendRef);
      return fail(409, "retry", "Cet appel d'offres vient de changer. Recharge la page et réessaie.");
    }
  } catch (err) {
    if (extendRef) await refund(env, "extend", extendRef);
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

// Image de l'avis (JPG, PNG ou WebP, paysage 16:9), envoyée telle quelle dans le corps de la requête. Brouillon seulement.
export async function putImage(request: Request, env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "published_locked", "L'image ne se change plus après publication.");
  if (Number(request.headers.get("Content-Length") ?? "0") > MAX_IMAGE_BYTES) return fail(413, "too_large", "L'image dépasse 5 Mo.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE_BYTES) return fail(413, "too_large", "L'image dépasse 5 Mo.");
  const info = readImage(bytes);
  if (!info) return fail(415, "not_image", "Choisis une image JPG, PNG ou WebP.");
  if (info.width < MIN_WIDTH || info.height < MIN_HEIGHT) return fail(400, "image_too_small", `L'image est trop petite : ${MIN_WIDTH} × ${MIN_HEIGHT} pixels au moins.`);
  if (!isLandscape(info)) return fail(400, "image_ratio", "L'image doit être au format paysage 16:9.");
  const key = `ao/${id}/image-${crypto.randomUUID().slice(0, 8)}.${info.ext}`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: info.type }, customMetadata: { uploadedBy: viewer.userId } });
  await env.DB.prepare(`UPDATE issuer_tenders SET image_key = ?, updated_at = datetime('now') WHERE id = ?`).bind(key, id).run();
  if (loaded.tender.image_key) await env.FILES.delete(loaded.tender.image_key);
  return getMyTender(env, viewer, id);
}

export async function getImage(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const object = loaded.tender.image_key ? await env.FILES.get(loaded.tender.image_key) : null;
  if (!object) return fail(404, "no_image", "Aucune image.");
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}

export async function deleteImage(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "published_locked", "L'image ne se retire plus après publication.");
  if (loaded.tender.image_key) await env.FILES.delete(loaded.tender.image_key);
  await env.DB.prepare(`UPDATE issuer_tenders SET image_key = NULL, updated_at = datetime('now') WHERE id = ?`).bind(id).run();
  return getMyTender(env, viewer, id);
}

export async function deleteDraft(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  if (loaded.tender.status !== "draft") return fail(409, "not_draft", "Un avis publié ne se supprime pas : annule-le.");
  if (loaded.tender.image_key) await env.FILES.delete(loaded.tender.image_key);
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
  if (!t.image_key) missing.push("image");
  if (t.description.length < 80 && !t.doc_key) missing.push("descriptionOrDocument");
  if (parseList<RequiredDoc>(t.required_docs).length === 0) missing.push("requiredDocs");
  const criteria = parseCriteria(t.criteria);
  if (criteria.items.length === 0 || !criteria.priority) missing.push("criteria");
  if (!t.deadline_at) missing.push("deadlineAt");
  else {
    const deadline = new Date(t.deadline_at.replace(" ", "T") + ":00Z").getTime();
    if (deadline < now.getTime() + 24 * 3600 * 1000) missing.push("deadlineTooSoon");
    // Durée maximale d'une publication : MAX_PUBLICATION_DAYS, comptée à partir d'aujourd'hui.
    if (publicationDays(now.getTime(), t.deadline_at) > MAX_PUBLICATION_DAYS) missing.push("deadlineTooFar");
  }
  return missing;
}

export async function publishTender(env: Env, viewer: Viewer, id: string): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const { tender } = loaded;
  // Compte de test : l'AO reste caché aux autres et ne prévient personne (tenders.status = 'test'), sans fiche publique.
  const test = await isTester(env.TENDERS_DB, viewer.userId);
  if (env.PUBLISH_OPEN !== "1" && !test) return fail(403, "publish_closed", "La publication ouvre bientôt. Ton brouillon est enregistré.");
  if (loaded.orgStatus !== "approved") return fail(403, "org_not_approved", "Vérifie d'abord ton entreprise dans « Mon entreprise » (site web et adresse email du même domaine).");
  if (tender.status !== "draft") return fail(409, "already_published", "Cet appel d'offres est déjà publié.");
  const missing = missingForPublish(tender);
  if (missing.length) return fail(400, "incomplete", "Il manque des informations avant de publier.", { missing });

  // Coût : 25 AOM par tranche de 15 jours entre maintenant et la date limite. Débit d'abord : sans AOM, rien n'est publié.
  const q = quote(Date.now(), tender.deadline_at!, 0);
  if (q.tooLong) return tooLong();
  const paid = await debit(env, viewer.userId, q.toPay, "publish", tender.title);
  if (!paid.ok) return paid.response;

  // Réservation atomique : deux clics simultanés ne publient pas deux fois (les AOM du second sont rendus).
  const tenderId = `src_aomakity_${tender.id}`;
  const claim = await env.DB.prepare(
    `UPDATE issuer_tenders SET status = 'published', tender_id = ?, published_at = datetime('now'), credits_paid = ?, updated_at = datetime('now')
     WHERE id = ? AND status = 'draft'`
  )
    .bind(tenderId, q.slices, id)
    .run();
  if (!claim.meta.changes) {
    await refund(env, "publish", paid.ref);
    return fail(409, "already_published", "Cet appel d'offres est déjà publié.");
  }
  const published = (await env.DB.prepare(`SELECT * FROM issuer_tenders WHERE id = ?`).bind(id).first<IssuerTenderRow>())!;
  try {
    const buyerId = test ? null : await ensurePage(env, loaded.org, viewer); // fiche à suivre
    await publishToFeed(env, published, loaded.orgName, buyerId, viewer.companyCard?.logoKey ?? null, test);
  } catch (err) {
    // Échec chez nous : retour au brouillon et AOM rendus, pour permettre un nouvel essai.
    await env.DB.prepare(`UPDATE issuer_tenders SET status = 'draft', tender_id = NULL, published_at = NULL, credits_paid = 0 WHERE id = ?`).bind(id).run();
    const refunded = await refund(env, "publish", paid.ref);
    console.log(JSON.stringify({ level: "error", worker: "issuer", tender: id, message: `publication : ${String(err)}` }));
    return fail(502, "publish_failed", refunded ? "La publication a échoué. Tes AOM ont été rendus. Réessaie dans un instant." : "La publication a échoué. Écris-nous : tes AOM te seront rendus.");
  }
  return ok({ tender: view(published), aomUsed: q.toPay, url: `${env.FRONTEND_URL}/ao/${tenderId}` });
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

// GET /issuer/tenders/:id/quote?deadlineAt=… : AOM nécessaires pour publier (brouillon) ou reporter (publié) avec cette
// date limite, et solde disponible. Sert au site à afficher « Cette publication coûte 50 AOM » avant le clic.
export async function quoteTender(env: Env, viewer: Viewer, id: string, url: URL): Promise<Response> {
  const loaded = await loadOwned(env, viewer, id);
  if (!loaded.ok) return loaded.response;
  const { tender } = loaded;
  const deadline = parseDeadline(url.searchParams.get("deadlineAt")) ?? tender.deadline_at;
  if (!deadline) return fail(400, "invalid_deadline", "Indique une date limite.");
  const published = tender.status === "published" && tender.published_at;
  const q = quote(published ? toMs(tender.published_at!) : Date.now(), deadline, published ? tender.credits_paid : 0);
  return ok({ ...q, maxDays: MAX_PUBLICATION_DAYS, have: await balance(env, viewer.userId) });
}
