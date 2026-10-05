import type { Env } from "./types";

// Pas de système de rôles construit nulle part (produit à un seul fondateur) — un secret
// partagé unique suffit pour les routes /api/admin/* en V1.
// Garde explicite sur ADMIN_SECRET (05/10/2026, audit) : sans elle, un secret non posé
// (undefined) aurait laissé passer l'en-tête littéral "Bearer undefined" — même piège déjà
// évité partout ailleurs (RELAY_SECRET, ADMIN_ALERT_SECRET...).
export function isAdminAuthorized(request: Request, env: Env): boolean {
  return !!env.ADMIN_SECRET && request.headers.get("Authorization") === `Bearer ${env.ADMIN_SECRET}`;
}
