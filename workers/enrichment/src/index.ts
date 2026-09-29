import type { EnrichmentQueueMessage, Env } from "./types";
import { enrichTender } from "./enrich";

export default {
  async queue(batch: MessageBatch<EnrichmentQueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await enrichTender(env, message.body);
        message.ack();
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "error",
            worker: "enrichment",
            tenderId: message.body.tenderId,
            message: String(err),
          })
        );
        message.retry();
      }
    }
  },
};
