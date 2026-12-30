import type { Env, Tender } from "./types";
import { logoUrl, pushToUser } from "./push";

// Notifications de la cloche pour les sources et acheteurs suivis (30/09/2026, décisions de Kevin) :
//  - Nakry et Nimba : un AO publié par une source suivie ou lancé par un émetteur suivi, dans la zone du forfait
//    (Nakry = Conakry, Nimba = toute la Guinée). La zone est la seule différence entre les deux forfaits (26/12/2026) ;
//    elle vaut aussi pour les sources (30/12/2026) : sinon, suivre toutes les sources contournerait la limite de Nakry.
// Une seule notification par utilisateur et par AO (index unique), même s'il suit à la fois la source et l'acheteur.
// Renvoie, par utilisateur, les phrases « Tu suis … » pour le bloc « Pourquoi tu reçois cette alerte » de l'email Entreprise.
// Pastille affichée dans la liste des notifications (logo de l'acheteur ou de la source, sinon initiales colorées).
interface Avatar {
  name: string;
  logo_url: string | null;
  accent_color: string | null;
  initials: string | null;
}

export async function notifyFollowers(env: Env, tender: Tender): Promise<Map<string, string[]>> {
  const reasons = new Map<string, string[]>();
  const bySource = new Set<string>();
  const byBuyer = new Set<string>();

  if (tender.source) {
    const { results } = await env.DB_TENDERS.prepare(`SELECT user_id FROM source_follows WHERE source_id = ? AND notify = 1`).bind(tender.source).all<{ user_id: string }>();
    results.forEach((r) => bySource.add(r.user_id));
  }
  let buyerName: string | null = null;
  let buyerAvatar: Avatar | null = null;
  if (tender.buyer_id) {
    const buyer = await env.DB_TENDERS.prepare(`SELECT name, logo_url, accent_color, initials FROM buyers WHERE id = ? AND profile_public = 1`).bind(tender.buyer_id).first<Avatar>();
    if (buyer) {
      buyerName = buyer.name;
      buyerAvatar = buyer;
      const { results } = await env.DB_TENDERS.prepare(`SELECT user_id FROM buyer_follows WHERE buyer_id = ? AND notify = 1`).bind(tender.buyer_id).all<{ user_id: string }>();
      results.forEach((r) => byBuyer.add(r.user_id));
    }
  }
  const candidates = [...new Set([...bySource, ...byBuyer])];
  if (candidates.length === 0) return reasons;

  const source = tender.source
    ? await env.DB_TENDERS.prepare(`SELECT name, logo_url, accent_color, initials FROM sources WHERE id = ?`).bind(tender.source).first<Avatar>()
    : null;
  const sourceName = source?.name ?? "Une source";

  // Les utilisateurs par lots (limite de paramètres d'une requête D1).
  const users: Array<{ id: string; plan: "pro" | "entreprise" }> = [];
  for (let i = 0; i < candidates.length; i += 50) {
    const chunk = candidates.slice(i, i + 50);
    const { results } = await env.DB_USERS.prepare(
      `SELECT id, plan FROM users WHERE id IN (${chunk.map(() => "?").join(",")}) AND plan IN ('pro', 'entreprise') AND email_verified = 1 AND notif_follows_enabled = 1`
    )
      .bind(...chunk)
      .all<{ id: string; plan: "pro" | "entreprise" }>();
    users.push(...results);
  }

  const tenderTitle = tender.display_title || tender.title;
  for (const user of users) {
    if (user.plan !== "entreprise" && tender.region !== "Conakry") continue;
    const viaSource = bySource.has(user.id);
    const viaBuyer = byBuyer.has(user.id);

    const list: string[] = [];
    if (viaBuyer && buyerName) list.push(`Tu suis l'émetteur ${buyerName}`);
    if (viaSource) list.push(`Tu suis la source ${sourceName}`);
    reasons.set(user.id, list);

    const title = viaBuyer && buyerName ? `${buyerName} a lancé un nouvel appel d'offres` : `${sourceName} a publié un nouvel appel d'offres`;
    const notificationId = crypto.randomUUID();
    const inserted = await env.DB_USERS.prepare(
      `INSERT OR IGNORE INTO notifications (id, user_id, kind, title, body, data, tender_id) VALUES (?, ?, 'followed', ?, ?, ?, ?)`
    )
      .bind(notificationId, user.id, title, tenderTitle, JSON.stringify({ tenderIds: [tender.id], reasons: list, avatar: viaBuyer && buyerAvatar ? buyerAvatar : source }), tender.id)
      .run();
    // Un doublon (notification déjà créée) n'est pas renvoyé sur l'appareil. Le clic ouvre cette notification dans l'application.
    if (inserted.meta.changes > 0) await pushToUser(env, user.id, { title, body: tenderTitle, url: `/app?notif=${notificationId}`, tag: `tender-${tender.id}`, icon: logoUrl(env, (viaBuyer && buyerAvatar ? buyerAvatar : source)?.logo_url) });
  }
  return reasons;
}
