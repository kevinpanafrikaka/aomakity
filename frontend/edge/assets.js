// Petit worker devant les fichiers /assets/* (29/12/2026). Pendant les secondes qui suivent une mise en ligne, un centre
// Cloudflare peut encore servir l'ancienne version : le nouveau fichier CSS ou JS y est inconnu, et le mode « application
// à page unique » répondait la page HTML à sa place, gardée un an par le navigateur (_headers) : page sans style.
// Ici : fichier absent = vraie erreur 404, jamais mise en cache. index.html réessaie alors tout seul.
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (!response.headers.get("content-type")?.includes("text/html")) {
      // Les règles de _headers ne s'appliquent pas toujours aux réponses d'un worker : cache d'un an reposé ici.
      const headers = new Headers(response.headers);
      if (response.ok || response.status === 304) headers.set("cache-control", "public, max-age=31536000, immutable");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
    return new Response("Fichier introuvable", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  },
};
