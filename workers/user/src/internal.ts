import { companyDomain } from "./company-verify";
import { missingForEntreprise, readOrganisation } from "./organisation";
import { recomputePlan, syncTeam } from "./team";
import type { Env, SetPlanRequest } from "./types";

// Appelé par payment via Service Binding après confirmation d'un paiement — seule route
// qui modifie users.plan, pour garder une source de vérité unique sur qui peut le faire.
export async function setPlan(env: Env, body: SetPlanRequest): Promise<Response> {
  // payment décrit l'abonnement PERSONNEL de l'utilisateur (own_plan). users.plan est ensuite recalculé : le meilleur
  // entre cet abonnement et le forfait reçu d'une équipe éventuelle (voir team.ts). Si c'est un admin d'équipe, ses
  // membres sont remis en cohérence (expiration -> ils perdent le forfait, Entreprise -> Pro -> places en trop retirées).
  await env.DB.prepare(`UPDATE users SET own_plan = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(body.plan, body.userId)
    .run();
  await recomputePlan(env, body.userId);
  try {
    await syncTeam(env, body.userId, true);
  } catch (err) {
    // own_plan est déjà posé : l'appel est idempotent, l'appelant peut le rejouer (le cron d'expiration de payment le fait le lendemain).
    console.log(JSON.stringify({ level: "error", worker: "user", userId: body.userId, message: `syncTeam : ${String(err)}` }));
    return Response.json({ ok: false, error: { code: "team_sync_failed", message: "Synchronisation de l'équipe à rejouer" } }, { status: 500 });
  }
  return Response.json({ ok: true });
}

// Appelé par payment avant d'initier un abonnement Entreprise : le profil Organisation doit contenir tous les champs
// exigés pour ce forfait (RCCM, NIF, email professionnel, site web… voir missingForEntreprise).
export async function isOrganisationComplete(env: Env, userId: string): Promise<Response> {
  const user = await env.DB.prepare(`SELECT company_id FROM users WHERE id = ?`).bind(userId).first<{ company_id: string }>();
  const organisation = user ? await readOrganisation(env, user.company_id) : null;
  const missing = missingForEntreprise(organisation);
  const verifyRow = user
    ? await env.DB.prepare(`SELECT website, domain_verified_at FROM companies WHERE id = ?`)
        .bind(user.company_id)
        .first<{ website: string | null; domain_verified_at: string | null }>()
    : null;
  // Offre de lancement (23/12/2026) : payment limite le mois Entreprise offert à une fois par organisation. Clés
  // normalisées (décision de Kevin) : majuscules, sans espaces, points, tirets ni barres obliques, pour que
  // « GN.TCC.2024.B.04538 » et « gn tcc 2024 b 04538 » soient la même entreprise.
  const key = (value: string | null | undefined) => (value ? value.toUpperCase().replace(/[\s.\-/]/g, "") || null : null);
  return Response.json({
    ok: true,
    complete: missing.length === 0,
    missing,
    companyId: user?.company_id ?? null,
    rccmKey: key(organisation?.registration_number),
    nifKey: key(organisation?.nif),
    // Offre de lancement (27/12/2026) : le mois Nimba offert exige l'entreprise vérifiée (site + email du domaine) ;
    // le domaine vérifié sert de clé « une fois par organisation ».
    verified: Boolean(verifyRow?.domain_verified_at),
    domainKey: verifyRow?.domain_verified_at ? companyDomain(verifyRow.website) : null,
  });
}

// Appelé par payment via Service Binding avant d'initier un abonnement — CDC §5.1 : "mon
// email doit être vérifié avant que tout abonnement payant ou toute alerte ne s'active".
// payment n'a pas d'accès direct à db-users, d'où ce petit endpoint interne dédié plutôt
// qu'un champ email_verified dans le JWT (qui resterait figé à sa valeur au moment de
// l'émission du token jusqu'au prochain refresh).
export async function isEmailVerified(env: Env, userId: string): Promise<Response> {
  const user = await env.DB.prepare(`SELECT email_verified FROM users WHERE id = ?`)
    .bind(userId)
    .first<{ email_verified: number }>();
  return Response.json({ ok: true, verified: user?.email_verified === 1 });
}

// Onglet admin « Utilisateurs » (10/10/2026) : api-gateway a déjà vérifié que l'appelant est admin avant de
// router ici (voir admin-guard.ts), comme pour /sources de collector — pas de second contrôle nécessaire.
export async function listAdminUsers(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT id, email, plan, is_admin, email_verified, first_name, last_name, created_at FROM users ORDER BY created_at DESC LIMIT 200`
  ).all();
  return Response.json({ ok: true, users: results });
}

// Appelé par payment : email de confirmation de paiement, et coordonnées exigées par Chariow pour créer un paiement
// (prénom, nom, téléphone). payment n'a pas accès à db-users.
export async function getUserContact(env: Env, userId: string): Promise<Response> {
  const row = await env.DB.prepare(`SELECT email, first_name, last_name, whatsapp_number FROM users WHERE id = ?`)
    .bind(userId)
    .first<{ email: string; first_name: string | null; last_name: string | null; whatsapp_number: string | null }>();
  if (!row) return Response.json({ ok: false, error: { code: "not_found", message: "Utilisateur introuvable" } }, { status: 404 });
  // Premier mot seulement, comme partout où on salue l'utilisateur.
  const firstName = row.first_name?.trim().split(/\s+/)[0] || null;
  return Response.json({
    ok: true,
    email: row.email,
    firstName,
    fullFirstName: row.first_name?.trim() || null,
    lastName: row.last_name?.trim() || null,
    phone: row.whatsapp_number || null,
  });
}
