import { fail, ok, readJson, text } from "./http";
import { pageId, syncPageLogo } from "./page";
import type { Env, OrgKind, OrgRow, Viewer } from "./types";

// Organisation de la personne connectée (null si elle n'est émettrice de rien).
// Décision de Kevin (25/12/2026) : UN compte par organisation, sans rôles ni invitations. Si plusieurs personnes
// publient pour l'organisation, elles partagent ce compte. La table issuer_members garde une seule ligne par organisation
// (sa colonne role n'est plus lue).
// Vérification (27/12/2026, décision de Kevin) : une organisation émettrice est validée dès que l'entreprise du compte
// est vérifiée dans « Mon entreprise » (site web + adresse email du même domaine confirmée par code). Plus d'examen
// manuel pour l'ouverture ; l'administrateur garde la suspension. Une organisation refusée ou suspendue n'est pas rouverte.
// Depuis le 30/12/2026, l'organisation émettrice est créée toute seule à partir de « Mon entreprise », et la suit (nom,
// email, site, ville) : l'émetteur ne ressaisit jamais ce qu'il a déjà donné. Son statut n'est jamais rouvert ici, et son
// type n'est posé qu'à la création (l'administrateur peut le corriger en « bailleur »).
export async function syncVerified(env: Env, viewer: Viewer): Promise<void> {
  if (!viewer.companyVerified || !viewer.companyName) return;
  const card = viewer.companyCard;
  const values = [viewer.companyName, card?.email ?? "", card?.website ?? null, card?.city ?? null];
  const org = await orgOf(env, viewer.userId);
  if (!org) {
    const id = crypto.randomUUID();
    try {
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO issuer_orgs (id, name, email, website, city, kind, status, reviewed_at, created_by) VALUES (?, ?, ?, ?, ?, ?, 'approved', datetime('now'), ?)`
        ).bind(id, ...values, kindOf(card?.nature ?? null), viewer.userId),
        env.DB.prepare(`INSERT INTO issuer_members (org_id, user_id, role) VALUES (?, ?, 'admin')`).bind(id, viewer.userId),
      ]);
    } catch (err) {
      // Deux requêtes en même temps : la seconde est annulée en entier (user_id est unique), l'organisation existe déjà.
      if (!(await orgOf(env, viewer.userId))) throw err;
    }
    return;
  }
  const same = org.name === values[0] && org.email === values[1] && org.website === values[2] && org.city === values[3];
  if (same && org.status !== "pending") return;
  await env.DB.prepare(
    `UPDATE issuer_orgs SET name = ?, email = ?, website = ?, city = ?, reviewed_at = CASE status WHEN 'pending' THEN datetime('now') ELSE reviewed_at END,
       status = CASE status WHEN 'pending' THEN 'approved' ELSE status END, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(...values, org.id)
    .run();
}

const kindOf = (nature: string | null): OrgKind => (nature === "public" || nature === "ong" ? nature : "prive");

export async function orgOf(env: Env, userId: string): Promise<OrgRow | null> {
  return env.DB.prepare(`SELECT o.* FROM issuer_members m JOIN issuer_orgs o ON o.id = m.org_id WHERE m.user_id = ?`)
    .bind(userId)
    .first<OrgRow>();
}

function publicOrg(org: OrgRow) {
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
    createdAt: org.created_at,
  };
}

export async function getMyOrg(env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (org) await syncPageLogo(env, org, viewer).catch((err) => console.log(JSON.stringify({ level: "warn", worker: "issuer", org: org.id, message: `logo de la fiche : ${String(err)}` })));
  return ok({ organisation: org ? publicOrg(org) : null });
}

// ---- Administration (protégée par api-gateway : requireAdmin) ----

export async function adminListOrgs(env: Env, url: URL): Promise<Response> {
  const status = url.searchParams.get("status");
  const where = status && ["pending", "approved", "rejected", "suspended"].includes(status) ? "WHERE o.status = ?" : "";
  const statement = env.DB.prepare(
    `SELECT o.*, (SELECT COUNT(*) FROM issuer_tenders t WHERE t.org_id = o.id AND t.status <> 'draft') AS published_count
     FROM issuer_orgs o ${where} ORDER BY CASE o.status WHEN 'pending' THEN 0 ELSE 1 END, o.created_at DESC LIMIT 200`
  );
  const { results } = await (where ? statement.bind(status) : statement).all<OrgRow & { published_count: number }>();
  return ok({ organisations: results });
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
    `UPDATE issuer_orgs SET status = ?, review_note = ?, buyer_id = ?, reviewed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`
  )
    .bind(status, note, buyerId, org.id)
    .run();
  // Une organisation suspendue ou refusée perd sa fiche publique, sans l'effacer (réversible).
  await env.TENDERS_DB.prepare(`UPDATE buyers SET profile_public = ? WHERE id = ?`).bind(status === "approved" ? 1 : 0, pageId(org.id)).run();
  return ok({ id: org.id, status, buyerId });
}
