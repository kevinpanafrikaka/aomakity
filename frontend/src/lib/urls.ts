// Les 3 espaces du site (décision de Kevin, 25/12/2026) : chacun est construit à part et servi par son propre worker.
//   site  → aomakity.com        (accueil et pages publiques)
//   app   → app.aomakity.com    (inscription, espace soumissionnaire, futur espace émetteur, fiches /ao/:id)
//   admin → admin.aomakity.com  (administration)
// __AOM_TARGET__ est fixé par vite.config.ts au moment de la construction (variable AOM_TARGET, « app » par défaut).
// Un lien vers une page du même espace reste relatif ; un lien vers un autre espace devient une adresse complète.
declare const __AOM_TARGET__: "site" | "app" | "admin";

export type Target = "site" | "app" | "admin";
export const TARGET: Target = __AOM_TARGET__;

const SITE_URL: string = import.meta.env.VITE_SITE_URL || "https://aomakity.com";
const APP_URL: string = import.meta.env.VITE_APP_URL || "https://app.aomakity.com";
const ADMIN_URL: string = import.meta.env.VITE_ADMIN_URL || "https://admin.aomakity.com";

export function siteHref(path: string): string {
  return TARGET === "site" ? path : `${SITE_URL}${path}`;
}

export function appHref(path: string): string {
  return TARGET === "app" ? path : `${APP_URL}${path}`;
}

export function adminHref(path: string): string {
  return TARGET === "admin" ? path : `${ADMIN_URL}${path}`;
}

// Quitte l'espace courant (redirection complète du navigateur, pas une navigation interne de React).
export function leaveTo(url: string): void {
  window.location.replace(url);
}
