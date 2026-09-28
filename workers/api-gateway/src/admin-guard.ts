import type { Env } from "./types";

// Pas de système de rôles construit nulle part (produit à un seul fondateur) — un secret
// partagé unique suffit pour les routes /api/admin/* en V1.
export function isAdminAuthorized(request: Request, env: Env): boolean {
  return request.headers.get("Authorization") === `Bearer ${env.ADMIN_SECRET}`;
}
