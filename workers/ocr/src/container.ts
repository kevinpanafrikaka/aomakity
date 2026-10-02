import { Container } from "@cloudflare/containers";

const LAST_ACTIVITY = "aomakity:lastActivity";

// Conteneur OCR (Tesseract + PyMuPDF, voir ../container). Se rendort après 30 secondes sans appel (réduit le 02/10/2026) : la mémoire réservée
// est facturée tant qu'il est éveillé.
// FILET DE SÉCURITÉ ANTI-FACTURE (02/10/2026) : une instance démarrée par un `wrangler deploy` n'est pas pilotée par `sleepAfter` et tournait en
// continu (≈ 100 $/mois pour les deux conteneurs). Chaque appel note l'heure ; le cron du worker appelle `reapIfIdle`, qui arrête l'instance
// (quelle que soit la façon dont elle a démarré) si elle n'a servi à personne depuis assez longtemps.
export class OcrContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "30s";

  override async fetch(request: Request): Promise<Response> {
    await this.ctx.storage.put(LAST_ACTIVITY, Date.now());
    try {
      return await super.fetch(request);
    } finally {
      await this.ctx.storage.put(LAST_ACTIVITY, Date.now());
    }
  }

  async reapIfIdle(maxIdleMs: number): Promise<string> {
    const state = await this.getState();
    if (state.status === "stopped" || state.status === "stopped_with_code") return "arrêté";
    const last = (await this.ctx.storage.get<number>(LAST_ACTIVITY)) ?? 0;
    if (Date.now() - last < maxIdleMs) return "actif";
    await this.destroy();
    return "détruit";
  }
}
