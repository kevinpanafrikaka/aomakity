import type { Env, SetPlanRequest } from "./types";

// Appelé par payment via Service Binding après confirmation d'un paiement — seule route
// qui modifie users.plan, pour garder une source de vérité unique sur qui peut le faire.
export async function setPlan(env: Env, body: SetPlanRequest): Promise<Response> {
  await env.DB.prepare(`UPDATE users SET plan = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(body.plan, body.userId)
    .run();
  return Response.json({ ok: true });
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
