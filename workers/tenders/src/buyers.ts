import type { AuthedUser, Env } from "./types";

// Fiches publiques des acheteurs (30/09/2026, migration 027). Même principe que les fiches des sources : un « compte » sans
// connexion, créé et géré par AOMakity. Une fiche n'est visible que si profile_public = 1 (validation du regroupement des noms
// par Kevin, voir docs/acheteurs.md). Les chiffres sont calculés à la lecture à partir des avis : ils ne peuvent pas être faux
// sans que les avis le soient. Les contacts viennent des avis eux-mêmes et gardent l'avis d'origine et la date.
const SLUG = /^[a-z0-9-]{1,70}$/;
const OPEN = `((t.deadline_at IS NULL AND (t.published_at IS NULL OR date(t.published_at) >= date('now', '-90 days'))) OR date(t.deadline_at) >= date('now'))`;

// Adresses de service (contact@, procurement@, appel.offres@…) affichées ; les adresses qui semblent viser une personne
// (prenom.nom@) ne sont pas montrées sur la fiche publique — elles restent dans l'avis d'origine, où l'acheteur les a publiées.
const ROLE_ADDRESS = /(contact|info|infos|procurement|achats?|appels?|offres?|marches?|tender|tenders|bids?|rfq|secretariat|direction|admin|dg|prmp|commande|logistique|supply|finance|compta|courrier|accueil|communication|projet)/i;

const notFound = () => Response.json({ ok: false, error: { code: "not_found", message: "Acheteur introuvable" } }, { status: 404 });

const PROFILE_FIELDS = `b.id, b.slug, b.name, b.kind, b.description, b.website, b.accent_color, b.initials, b.logo_url, b.verified, b.managed_by,
  (SELECT COUNT(*) FROM tenders t WHERE t.buyer_id = b.id AND t.status = 'active' AND ${OPEN}) AS open_count,
  (SELECT COUNT(*) FROM tenders t WHERE t.buyer_id = b.id AND t.status IN ('active','closed','cancelled')) AS total_count,
  (SELECT COUNT(*) FROM buyer_follows f WHERE f.buyer_id = b.id) AS follower_count,
  (SELECT MAX(t.created_at) FROM tenders t WHERE t.buyer_id = b.id AND t.status = 'active' AND ${OPEN}) AS latest_at,
  (SELECT COUNT(*) FROM tenders t WHERE t.buyer_id = b.id AND t.status = 'active' AND NOT ${OPEN}) AS closed_count`;

async function withFollowing<T extends { id: string }>(env: Env, rows: T[], auth: AuthedUser | null): Promise<Array<T & { following?: boolean }>> {
  if (!auth || rows.length === 0) return rows;
  const { results } = await env.DB.prepare(`SELECT buyer_id FROM buyer_follows WHERE user_id = ?`).bind(auth.userId).all<{ buyer_id: string }>();
  const followed = new Set(results.map((r) => r.buyer_id));
  return rows.map((row) => ({ ...row, following: followed.has(row.id) }));
}

export async function listBuyerProfiles(env: Env, auth: AuthedUser | null): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT ${PROFILE_FIELDS} FROM buyers b WHERE b.profile_public = 1 ORDER BY open_count DESC, total_count DESC, b.name`
  ).all<{ id: string } & Record<string, unknown>>();
  return Response.json({ ok: true, buyers: await withFollowing(env, results, auth) });
}

export async function getBuyerProfile(env: Env, slug: string, auth: AuthedUser | null): Promise<Response> {
  if (!SLUG.test(slug)) return notFound();
  const buyer = await env.DB.prepare(`SELECT ${PROFILE_FIELDS} FROM buyers b WHERE b.slug = ? AND b.profile_public = 1`).bind(slug).first<{ id: string } & Record<string, unknown>>();
  if (!buyer) return notFound();

  const top = (column: string) =>
    env.DB.prepare(
      `SELECT ${column} AS label, COUNT(*) AS n FROM tenders t WHERE t.buyer_id = ? AND t.status IN ('active','closed','cancelled') AND ${column} IS NOT NULL GROUP BY ${column} ORDER BY n DESC LIMIT 3`
    )
      .bind(buyer.id)
      .all<{ label: string; n: number }>();
  const [sectors, regions, types, contacts, dates, sourceRows, activity] = await Promise.all([
    top("t.sector"),
    top("t.region"),
    top("t.procurement_type"),
    // Dédoublonné par (kind, value) : un même contact republié dans plusieurs avis ne doit apparaître qu'une fois sur la
    // fiche, avec le nombre d'avis où il a été vu et l'avis le plus récent (celui dont le lien est affiché).
    env.DB.prepare(
      `WITH deduped AS (
         SELECT c.kind, c.value, COUNT(*) AS seen_count, MAX(c.seen_at) AS seen_at,
           (SELECT c2.tender_id FROM buyer_contacts c2 WHERE c2.buyer_id = c.buyer_id AND c2.kind = c.kind AND c2.value = c.value ORDER BY c2.seen_at DESC LIMIT 1) AS tender_id
         FROM buyer_contacts c WHERE c.buyer_id = ? GROUP BY c.kind, c.value
       )
       SELECT d.kind, d.value, d.seen_count, d.seen_at, d.tender_id, COALESCE(t.display_title, t.title) AS tender_title
         FROM deduped d LEFT JOIN tenders t ON t.id = d.tender_id ORDER BY d.kind, d.seen_at DESC`
    )
      .bind(buyer.id)
      .all<{ kind: string; value: string; seen_count: number; tender_id: string | null; seen_at: string | null; tender_title: string | null }>(),
    env.DB.prepare(`SELECT MIN(published_at) AS first_at, MAX(published_at) AS last_at FROM tenders WHERE buyer_id = ? AND status IN ('active','closed','cancelled')`)
      .bind(buyer.id)
      .first<{ first_at: string | null; last_at: string | null }>(),
    // Sources qui ont publié ses avis (les plus fréquentes d'abord).
    env.DB.prepare(`SELECT s.slug AS slug, COUNT(*) AS n FROM tenders t JOIN sources s ON s.id = t.source WHERE t.buyer_id = ? AND t.status IN ('active','closed','cancelled') GROUP BY s.slug ORDER BY n DESC`)
      .bind(buyer.id)
      .all<{ slug: string; n: number }>(),
    env.DB.prepare(
      `SELECT SUM(CASE WHEN e.kind = 'view' THEN 1 ELSE 0 END) AS views, SUM(CASE WHEN e.kind = 'download' THEN 1 ELSE 0 END) AS downloads
         FROM tender_events e JOIN tenders t ON t.id = e.tender_id WHERE t.buyer_id = ?`
    )
      .bind(buyer.id)
      .first<{ views: number | null; downloads: number | null }>(),
  ]);
  const [withFlag] = await withFollowing(env, [buyer], auth);
  return Response.json({
    ok: true,
    buyer: { ...withFlag, first_at: dates?.first_at ?? null, last_at: dates?.last_at ?? null, total_views: activity?.views ?? 0, total_downloads: activity?.downloads ?? 0 },
    sources: sourceRows.results,
    stats: { sectors: sectors.results, regions: regions.results, types: types.results },
    contacts: contacts.results.filter((c) => c.kind !== "email" || ROLE_ADDRESS.test(c.value.split("@")[0] ?? "")),
    withheld: contacts.results.filter((c) => c.kind === "email" && !ROLE_ADDRESS.test(c.value.split("@")[0] ?? "")).length,
  });
}

export async function toggleBuyerFollow(env: Env, auth: AuthedUser, slug: string): Promise<Response> {
  if (!SLUG.test(slug)) return notFound();
  const buyer = await env.DB.prepare(`SELECT id FROM buyers WHERE slug = ? AND profile_public = 1`).bind(slug).first<{ id: string }>();
  if (!buyer) return notFound();
  const removed = await env.DB.prepare(`DELETE FROM buyer_follows WHERE user_id = ? AND buyer_id = ?`).bind(auth.userId, buyer.id).run();
  if ((removed.meta.changes ?? 0) > 0) return Response.json({ ok: true, following: false });
  await env.DB.prepare(`INSERT OR IGNORE INTO buyer_follows (user_id, buyer_id) VALUES (?, ?)`).bind(auth.userId, buyer.id).run();
  return Response.json({ ok: true, following: true });
}

export async function listFollowedBuyerSlugs(env: Env, auth: AuthedUser): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT b.slug FROM buyer_follows f JOIN buyers b ON b.id = f.buyer_id WHERE f.user_id = ?`).bind(auth.userId).all<{ slug: string }>();
  return Response.json({ ok: true, slugs: results.map((r) => r.slug) });
}

// « Signaler une erreur » : message court, connecté ou non. Limité à 5 signalements par jour et par fiche pour éviter le bourrage.
export async function reportBuyer(env: Env, request: Request, auth: AuthedUser | null, slug: string): Promise<Response> {
  if (!SLUG.test(slug)) return notFound();
  const body = (await request.json().catch(() => null)) as { message?: string } | null;
  const message = (body?.message ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (message.length < 5) {
    return Response.json({ ok: false, error: { code: "bad_request", message: "Décris l'erreur en quelques mots" } }, { status: 400 });
  }
  const buyer = await env.DB.prepare(`SELECT id FROM buyers WHERE slug = ? AND profile_public = 1`).bind(slug).first<{ id: string }>();
  if (!buyer) return notFound();
  const today = await env.DB.prepare(`SELECT COUNT(*) AS n FROM buyer_reports WHERE buyer_id = ? AND created_at >= datetime('now', '-1 day')`).bind(buyer.id).first<{ n: number }>();
  if ((today?.n ?? 0) >= 5) {
    return Response.json({ ok: false, error: { code: "too_many", message: "Déjà plusieurs signalements aujourd'hui. Merci, nous les lisons." } }, { status: 429 });
  }
  await env.DB.prepare(`INSERT INTO buyer_reports (buyer_id, message, user_id) VALUES (?, ?, ?)`).bind(buyer.id, message, auth?.userId ?? null).run();
  return Response.json({ ok: true });
}
