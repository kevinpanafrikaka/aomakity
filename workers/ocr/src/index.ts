import type { Env, OcrQueueMessage } from "./types";
import { getContainer } from "@cloudflare/containers";
import { processTender } from "./process-tender";
import { embedWithContainer, planRowsWithContainer } from "./container-client";

export { OcrContainer } from "./container";

// Plus longue lecture d'un document par le conteneur : ~3 minutes ; au-delà de 6 minutes sans aucun appel, l'instance est arrêtée (voir container.ts).
const MAX_IDLE_MS = 6 * 60_000;

export default {
  // Cron toutes les 5 minutes : filet de sécurité contre une instance du conteneur qui resterait éveillée (facturation de la mémoire).
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const outcome = await getContainer(env.OCR_CONTAINER, "ocr").reapIfIdle(MAX_IDLE_MS);
    if (outcome === "détruit") console.log(JSON.stringify({ level: "warn", worker: "ocr", message: "instance du conteneur OCR inactive arrêtée par le filet de sécurité" }));
  },

  // Appel interne (service binding depuis enrichment) : POST /plan-rows {pdfKey} → lignes du plan de passation lues par le conteneur (sans IA).
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "POST" || (url.pathname !== "/plan-rows" && url.pathname !== "/embed")) return new Response("Not found", { status: 404 });
    // Garde explicite sur INTERNAL_SECRET (05/10/2026, audit) : sans elle, un secret non posé (undefined)
    // aurait laissé passer l'en-tête littéral "Bearer undefined" — ce worker a sa propre adresse workers.dev
    // publique même s'il n'est normalement appelé que par service binding.
    if (!env.INTERNAL_SECRET || request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) return new Response("Unauthorized", { status: 401 });
    // POST /embed {texts} → {vectors} : vecteurs de sens (AO similaires).
    if (url.pathname === "/embed") {
      const { texts } = (await request.json().catch(() => ({}))) as { texts?: string[] };
      if (!Array.isArray(texts) || texts.length === 0 || texts.length > 64) return Response.json({ ok: false, error: "texts requis (1 à 64)" }, { status: 400 });
      const vectors = await embedWithContainer(env, texts);
      return vectors ? Response.json({ ok: true, vectors }) : Response.json({ ok: false, error: "embedding impossible" }, { status: 502 });
    }
    const { pdfKey } = (await request.json().catch(() => ({}))) as { pdfKey?: string };
    if (!pdfKey) return Response.json({ ok: false, error: "pdfKey requis" }, { status: 400 });
    const object = await env.PDFS.get(pdfKey);
    if (!object) return Response.json({ ok: false, error: "fichier introuvable" }, { status: 404 });
    const result = await planRowsWithContainer(env, await object.arrayBuffer(), pdfKey);
    return result ? Response.json({ ok: true, ...result }) : Response.json({ ok: false, error: "lecture impossible" }, { status: 502 });
  },

  async queue(batch: MessageBatch<OcrQueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await processTender(env, message.body);
        message.ack();
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "error",
            worker: "ocr",
            tenderId: message.body.tenderId,
            message: String(err),
          })
        );
        // Quota Workers AI (10 000 neurons/jour, plan Free) épuisé : réessayer tout de suite
        // ne fait que brûler les tentatives de la file — on attend plusieurs heures (le quota
        // se remet à zéro chaque jour à 00:00 UTC). Sinon, backoff exponentiel court.
        const quotaExhausted = String(err).includes("daily free allocation");
        // Browser Rendering (plan Free) : 10 min de navigateur par jour ("time limit exceeded for
        // today") et un nouveau navigateur toutes les 20 s ("Rate limit exceeded", déjà attendu dans
        // render-pdf.ts). Quand le quota journalier est épuisé, réessayer avant minuit UTC ne sert à
        // rien : on attend le plus longtemps que la file autorise (12 h).
        const browserDailyExhausted = String(err).includes("time limit exceeded for today");
        const browserRateLimited = String(err).includes("Rate limit exceeded");
        const delaySeconds = browserDailyExhausted
          ? 12 * 3600
          : quotaExhausted
            ? 3 * 3600
            : Math.min((browserRateLimited ? 120 : 60) * 2 ** (message.attempts - 1), 3600);
        message.retry({ delaySeconds });
      }
    }
  },
};
