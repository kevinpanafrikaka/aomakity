import { fail, ok, readJson, text } from "./http";
import { ORG_KINDS } from "./lists";
import { usableCredits } from "./credits";
import type { Env, OrgKind, OrgRow, Viewer } from "./types";

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

interface OrgInput {
  name?: unknown;
  kind?: unknown;
  email?: unknown;
  phone?: unknown;
  website?: unknown;
  city?: unknown;
  description?: unknown;
  address?: unknown;
  nif?: unknown;
}

// Organisation de la personne connectée (null si elle n'est émettrice de rien).
// Décision de Kevin (25/12/2026) : UN compte par organisation, sans rôles ni invitations. Si plusieurs personnes
// publient pour l'organisation, elles partagent ce compte. La table issuer_members garde une seule ligne par organisation
// (sa colonne role n'est plus lue).
export async function orgOf(env: Env, userId: string): Promise<OrgRow | null> {
  return env.DB.prepare(`SELECT o.* FROM issuer_members m JOIN issuer_orgs o ON o.id = m.org_id WHERE m.user_id = ?`)
    .bind(userId)
    .first<OrgRow>();
}

// État de la vérification vu par l'organisation : todo (rien envoyé), review (examen manuel en cours), verified,
// rejected (motif dans reviewNote, peut refaire une demande), suspended.
export function verificationState(org: OrgRow): "todo" | "review" | "verified" | "rejected" | "suspended" {
  if (org.status === "approved") return "verified";
  if (org.status === "rejected") return "rejected";
  if (org.status === "suspended") return "suspended";
  return org.verify_submitted_at ? "review" : "todo";
}

export function publicOrg(org: OrgRow) {
  return {
    id: org.id,
    name: org.name,
    kind: org.kind,
    email: org.email,
    phone: org.phone,
    website: org.website,
    city: org.city,
    description: org.description,
    address: org.address,
    nif: org.nif,
    status: org.status,
    reviewNote: org.status === "rejected" || org.status === "suspended" ? org.review_note : null,
    linkedToBuyer: org.buyer_id !== null,
    credits: usableCredits(org),
    creditsExpireAt: usableCredits(org) > 0 ? org.credits_expire_at : null,
    createdAt: org.created_at,
    verification: {
      state: verificationState(org),
      method: org.verify_method,
      submittedAt: org.verify_submitted_at,
      verifiedAt: org.verified_at,
      email: org.verify_email_confirmed ? org.verify_email : null,
      regNumber: org.verify_reg_number,
      hasDocument: org.verify_doc_key !== null,
    },
  };
}

function validate(input: OrgInput, partial: boolean): { ok: true; values: Record<string, string | null> } | { ok: false; response: Response } {
  const values: Record<string, string | null> = {};
  const name = text(input.name, 160);
  if (!partial || input.name !== undefined) {
    if (!name || name.length < 3) return { ok: false, response: fail(400, "invalid_name", "Le nom de l'organisation doit faire au moins 3 caractères.") };
    values.name = name;
  }
  if (!partial || input.kind !== undefined) {
    if (typeof input.kind !== "string" || !(ORG_KINDS as readonly string[]).includes(input.kind)) {
      return { ok: false, response: fail(400, "invalid_kind", "Type d'organisation inconnu (public, bailleur, ong ou prive).") };
    }
    values.kind = input.kind as OrgKind;
  }
  if (!partial || input.email !== undefined) {
    const email = text(input.email, 254)?.toLowerCase() ?? null;
    if (!email || !EMAIL.test(email)) return { ok: false, response: fail(400, "invalid_email", "Adresse email de l'organisation invalide.") };
    values.email = email;
  }
  if (input.website !== undefined) {
    const website = text(input.website, 200);
    if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website)) return { ok: false, response: fail(400, "invalid_website", "Le site doit commencer par http:// ou https://.") };
    values.website = website;
  }
  if (input.phone !== undefined) values.phone = text(input.phone, 40);
  if (input.city !== undefined) values.city = text(input.city, 80);
  if (input.description !== undefined) values.description = text(input.description, 1000);
  // Coordonnées de facturation : figurent sur le reçu des achats de crédits.
  if (input.address !== undefined) values.address = text(input.address, 300);
  if (input.nif !== undefined) values.nif = text(input.nif, 40)?.toUpperCase() ?? null;
  return { ok: true, values };
}

export async function getMyOrg(env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  return ok({ organisation: org ? publicOrg(org) : null });
}

// Demande d'ouverture d'un espace émetteur. L'organisation reste « pending » jusqu'à la validation par un administrateur.
export async function createOrg(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  if (await orgOf(env, viewer.userId)) return fail(409, "already_member", "Ce compte est déjà rattaché à une organisation émettrice.");
  const parsed = await readJson<OrgInput>(request);
  if (!parsed.ok) return parsed.response;
  const checked = validate(parsed.data, false);
  if (!checked.ok) return checked.response;
  const v = checked.values;
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO issuer_orgs (id, name, kind, email, phone, website, city, description, address, nif, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, v.name, v.kind, v.email, v.phone ?? null, v.website ?? null, v.city ?? null, v.description ?? null, v.address ?? null, v.nif ?? null, viewer.userId),
    env.DB.prepare(`INSERT INTO issuer_members (org_id, user_id, role) VALUES (?, ?, 'admin')`).bind(id, viewer.userId),
  ]);
  const org = await orgOf(env, viewer.userId);
  return ok({ organisation: org ? publicOrg(org) : null }, 201);
}

// Modification par le compte de l'organisation. Le nom et le type ne changent plus une fois l'organisation validée
// (ils ont été vérifiés) : il faut alors passer par AOMakity.
export async function updateOrg(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return fail(404, "no_organisation", "Ce compte n'est rattaché à aucune organisation émettrice.");
  const parsed = await readJson<OrgInput>(request);
  if (!parsed.ok) return parsed.response;
  if (org.status === "approved" && (parsed.data.name !== undefined || parsed.data.kind !== undefined)) {
    return fail(403, "locked_identity", "Le nom et le type d'une organisation vérifiée ne se modifient que sur demande à AOMakity.");
  }
  const checked = validate(parsed.data, true);
  if (!checked.ok) return checked.response;
  const entries = Object.entries(checked.values);
  if (entries.length === 0) return ok({ organisation: publicOrg(org) });
  // Une demande refusée qu'on corrige repart en examen.
  const reopen = org.status === "rejected" ? ", status = 'pending', review_note = NULL" : "";
  await env.DB.prepare(
    `UPDATE issuer_orgs SET ${entries.map(([k]) => `${k} = ?`).join(", ")}${reopen}, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(...entries.map(([, value]) => value), org.id)
    .run();
  const updated = await orgOf(env, viewer.userId);
  return ok({ organisation: updated ? publicOrg(updated) : null });
}

// ---- Administration (protégée par api-gateway : requireAdmin) ----

export async function adminListOrgs(env: Env, url: URL): Promise<Response> {
  const status = url.searchParams.get("status");
  const where = status && ["pending", "approved", "rejected", "suspended"].includes(status) ? "WHERE o.status = ?" : "";
  const statement = env.DB.prepare(
    `SELECT o.*, (SELECT COUNT(*) FROM issuer_tenders t WHERE t.org_id = o.id AND t.status <> 'draft') AS published_count
     FROM issuer_orgs o ${where} ORDER BY CASE WHEN o.status = 'pending' AND o.verify_submitted_at IS NOT NULL THEN 0 WHEN o.status = 'pending' THEN 1 ELSE 2 END, COALESCE(o.verify_submitted_at, o.created_at) DESC LIMIT 200`
  );
  const { results } = await (where ? statement.bind(status) : statement).all<OrgRow & { published_count: number }>();
  // Jamais l'empreinte du code ni ses compteurs vers l'admin.
  const organisations = results.map((o) => ({
    id: o.id,
    name: o.name,
    kind: o.kind,
    email: o.email,
    phone: o.phone,
    website: o.website,
    city: o.city,
    nif: o.nif,
    status: o.status,
    reviewNote: o.review_note,
    createdBy: o.created_by,
    createdAt: o.created_at,
    reviewedAt: o.reviewed_at,
    publishedCount: o.published_count,
    verification: {
      state: verificationState(o),
      method: o.verify_method,
      submittedAt: o.verify_submitted_at,
      verifiedAt: o.verified_at,
      email: o.verify_email_confirmed ? o.verify_email : null,
      regNumber: o.verify_reg_number,
      hasDocument: o.verify_doc_key !== null,
    },
  }));
  return ok({ organisations });
}

interface ReviewInput {
  decision?: unknown;
  note?: unknown;
  buyerSlug?: unknown;
}

// Décision d'un administrateur : approve (peut publier), reject (motif obligatoire), suspend (plus de publication).
// buyerSlug rattache l'organisation à sa fiche d'émetteur d'AOM World (les AO publiés y apparaîtront).
export async function adminReviewOrg(request: Request, env: Env, orgId: string): Promise<Response> {
  const org = await env.DB.prepare(`SELECT * FROM issuer_orgs WHERE id = ?`).bind(orgId).first<OrgRow>();
  if (!org) return fail(404, "not_found", "Organisation introuvable.");
  const parsed = await readJson<ReviewInput>(request);
  if (!parsed.ok) return parsed.response;
  const decision = parsed.data.decision;
  const status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : decision === "suspend" ? "suspended" : null;
  if (!status) return fail(400, "invalid_decision", "Décision attendue : approve, reject ou suspend.");
  const note = text(parsed.data.note, 500);
  if (status !== "approved" && !note) return fail(400, "note_required", "Indique le motif : il est montré à l'organisation.");

  let buyerId = org.buyer_id;
  const slug = text(parsed.data.buyerSlug, 120);
  if (slug) {
    const buyer = await env.TENDERS_DB.prepare(`SELECT id FROM buyers WHERE slug = ?`).bind(slug).first<{ id: string }>();
    if (!buyer) return fail(404, "buyer_not_found", "Aucune fiche d'émetteur ne porte cet identifiant.");
    buyerId = buyer.id;
  }
  await env.DB.prepare(
    `UPDATE issuer_orgs SET status = ?, review_note = ?, buyer_id = ?, reviewed_at = datetime('now'),
       verified_at = CASE WHEN ? = 'approved' THEN COALESCE(verified_at, datetime('now')) ELSE verified_at END,
       verify_submitted_at = CASE WHEN ? = 'rejected' THEN NULL ELSE verify_submitted_at END, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(status, note, buyerId, status, status, org.id)
    .run();
  return ok({ id: org.id, status, buyerId });
}
