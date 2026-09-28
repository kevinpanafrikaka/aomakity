import type { Env, OcrQueueMessage } from "./types";
import { processTender } from "./process-tender";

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
        const delaySeconds = quotaExhausted ? 3 * 3600 : Math.min(60 * 2 ** message.attempts, 3600);
        message.retry({ delaySeconds });
      }
    }
  },
};
