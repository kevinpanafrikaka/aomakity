// Renouvellement automatique de la session. Le cookie d'accès dure 15 minutes ; le cookie de renouvellement, 30 jours.
// Sans ce relais, l'utilisateur serait déconnecté au bout de 15 minutes alors que sa session est encore valide.
// Toute requête à l'API qui envoie les cookies et reçoit un 401 déclenche UN renouvellement (partagé entre les requêtes
// simultanées), puis est rejouée une fois. Si le renouvellement échoue, la réponse 401 d'origine est rendue telle quelle.
const API_URL = import.meta.env.VITE_API_URL as string;

let pendingRefresh: Promise<boolean> | null = null;

function refreshSession(nativeFetch: typeof fetch): Promise<boolean> {
  pendingRefresh ??= nativeFetch(`${API_URL}/api/auth/refresh`, { method: "POST", credentials: "include" })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

export function installSessionRefresh(): void {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await nativeFetch(input, init);
    if (response.status !== 401 || typeof input !== "string" || init?.credentials !== "include") return response;
    // Les appels d'authentification eux-mêmes (connexion, renouvellement…) ne se rejouent pas.
    if (!input.startsWith(API_URL) || input.includes("/api/auth/")) return response;
    return (await refreshSession(nativeFetch)) ? nativeFetch(input, init) : response;
  };
}
