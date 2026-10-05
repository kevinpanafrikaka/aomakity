// Rechargement automatique après un déploiement (05/10/2026) : une PWA iOS ajoutée à l'écran d'accueil suspend
// son JavaScript quand elle passe en arrière-plan au lieu de recharger la page à la réouverture — l'appli peut
// donc rester bloquée sur une vieille version pendant des jours sans qu'aucun rechargement manuel (dans la
// barre d'adresse) ne soit possible, puisqu'il n'y a pas de barre d'adresse en mode plein écran. On vérifie
// donc nous-mêmes, à chaque retour au premier plan, si une version plus récente a été déployée (dist/version.json,
// écrit par vite.config.ts à chaque build, jamais mis en cache par le navigateur grâce à cache: "no-store").
declare const __BUILD_ID__: string;

async function isStale(): Promise<boolean> {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    if (!response.ok) return false;
    const data = (await response.json()) as { build?: string };
    return !!data.build && data.build !== __BUILD_ID__;
  } catch {
    return false; // réseau indisponible : on retentera au prochain retour au premier plan
  }
}

export function startVersionWatch(): void {
  let checking = false;
  const checkAndReload = () => {
    if (checking) return;
    checking = true;
    isStale()
      .then((stale) => {
        if (stale) window.location.reload();
      })
      .finally(() => {
        checking = false;
      });
  };

  // "pageshow" couvre aussi la restauration depuis le cache arrière (bfcache) sur les navigateurs qui l'utilisent ;
  // "visibilitychange" et "focus" couvrent la réouverture d'une PWA iOS suspendue en arrière-plan.
  window.addEventListener("pageshow", checkAndReload);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkAndReload();
  });
  window.addEventListener("focus", checkAndReload);
}
