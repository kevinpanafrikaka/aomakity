// Passe-plat pour l'instant — aucun fournisseur de proxy résidentiel n'est encore
// configuré (risque §10 "Blocage IP du scraper", mitigation prévue mais pas encore
// nécessaire tant qu'ARMP ne bloque pas). Si un blocage survient, brancher ici un
// des services listés en §13 (Firecrawl / Apify / WebScraping.AI) ou un vrai proxy
// résidentiel, sans changer l'appelant (crawler.ts).
export async function proxiedFetch(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, init);
}
