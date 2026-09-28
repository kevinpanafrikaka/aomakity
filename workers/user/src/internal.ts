import type { Env, SetPlanRequest } from "./types";

// Appelé par payment via Service Binding après confirmation d'un paiement — seule route
// qui modifie users.plan, pour garder une source de vérité unique sur qui peut le faire.
export async function setPlan(env: Env, body: SetPlanRequest): Promise<Response> {
  await env.DB.prepare(`UPDATE users SET plan = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(body.plan, body.userId)
    .run();
  return Response.json({ ok: true });
}
