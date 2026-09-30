import type { Env, OcrQueueMessage } from "./types";
import { processTender } from "./process-tender";

export { OcrContainer } from "./container";

export default {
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
