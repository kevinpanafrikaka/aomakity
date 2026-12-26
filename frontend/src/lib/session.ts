// Session côté navigateur.
//
// 1. Renouvellement automatique. Le cookie d'accès dure 15 minutes ; le cookie de renouvellement, 30 jours (et change à
//    chaque usage). Toute requête à l'API qui envoie les cookies et reçoit un 401 déclenche un renouvellement, puis est
//    rejouée une fois. Si le renouvellement échoue, la réponse 401 d'origine est rendue telle quelle.
//    Plusieurs onglets (ou plusieurs requêtes) peuvent expirer en même temps : le renouvellement passe par un verrou
//    partagé entre onglets (Web Locks), et chaque requête se rejoue d'abord — un autre onglet a peut-être déjà renouvelé.
//    Sans cela, deux renouvellements simultanés avec le même jeton feraient échouer le second (le jeton change à
//    chaque usage) et déconnecteraient l'utilisateur.
//
// 2. Indice « connecté » (localStorage, sans donnée sensible). Les cookies de session sont invisibles pour le site
//    (HttpOnly) : cet indice évite d'interroger l'API à chaque visite anonyme de la page d'accueil.
const API_URL = import.meta.env.VITE_API_URL as string;
const HINT_KEY = "makony:session";

// 3. Le même indice en cookie sur tout « .aomakity.com » (séparation en 3 espaces, 25/12/2026) : le localStorage n'est
//    pas partagé entre app.aomakity.com et aomakity.com, le cookie si. Il ne contient que « 1 » et ne donne aucun accès :
//    il sert seulement au site public à afficher « Ouvrir mon espace » au lieu de « Se connecter ».
const HINT_COOKIE = "aom_signed_in";
const SHARED_DOMAIN = "aomakity.com";

function onSharedDomain(): boolean {
  const host = window.location.hostname;
  return host === SHARED_DOMAIN || host.endsWith(`.${SHARED_DOMAIN}`);
}

function writeHintCookie(signedIn: boolean): void {
  if (!onSharedDomain()) return;
  const value = signedIn ? "1; Max-Age=2592000" : "; Max-Age=0";
  document.cookie = `${HINT_COOKIE}=${value}; Domain=.${SHARED_DOMAIN}; Path=/; Secure; SameSite=Lax`;
}

function hasHintCookie(): boolean {
  return document.cookie.split(";").some((part) => part.trim() === `${HINT_COOKIE}=1`);
}

export function setSessionHint(signedIn: boolean): void {
  writeHintCookie(signedIn);
  try {
    if (signedIn) localStorage.setItem(HINT_KEY, "1");
    else localStorage.removeItem(HINT_KEY);
  } catch {
    // stockage indisponible : l'indice est seulement une optimisation
  }
}

export function hasSessionHint(): boolean {
  try {
    if (localStorage.getItem(HINT_KEY) === "1") {
      // Personne déjà connectée avant la séparation des espaces : on pose aussi le cookie partagé.
      if (!hasHintCookie()) writeHintCookie(true);
      return true;
    }
  } catch {
    // stockage indisponible : on regarde seulement le cookie
  }
  return hasHintCookie();
}

export function installSessionRefresh(): void {
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await nativeFetch(input, init);
    if (typeof input !== "string" || init?.credentials !== "include") return response;
    // Les appels d'authentification eux-mêmes (connexion, renouvellement…) ne se rejouent pas.
    if (!input.startsWith(API_URL) || input.includes("/api/auth/")) return response;

    // Forfait refusé : le forfait est écrit dans le cookie d'accès (15 min), donc un abonnement tout juste activé n'y figure
    // pas encore. Un renouvellement relit le forfait en base ; on rejoue une seule fois avec le nouveau cookie.
    if (response.status === 403) {
      const denied = await response.clone().json().then((body: { error?: { code?: string } }) => body.error?.code === "plan_forbidden").catch(() => false);
      if (!denied) return response;
      // Même verrou que pour les 401 : le jeton de renouvellement change à chaque usage.
      const renew = () =>
        nativeFetch(`${API_URL}/api/auth/refresh`, { method: "POST", credentials: "include" })
          .then((r) => r.ok)
          .catch(() => false);
      const refreshed = await (navigator.locks ? navigator.locks.request("makony-session-refresh", renew) : renew());
      return refreshed ? nativeFetch(input, init) : response;
    }
    if (response.status !== 401) return response;

    const renewAndRetry = async (): Promise<Response> => {
      const retry = await nativeFetch(input, init); // déjà renouvelé par un autre onglet ou une autre requête ?
      if (retry.status !== 401) return retry;
      const refreshed = await nativeFetch(`${API_URL}/api/auth/refresh`, { method: "POST", credentials: "include" })
        .then((r) => r.ok)
        .catch(() => false);
      if (!refreshed) {
        setSessionHint(false);
        return response;
      }
      return nativeFetch(input, init);
    };

    return navigator.locks ? navigator.locks.request("makony-session-refresh", renewAndRetry) : renewAndRetry();
  };
}
