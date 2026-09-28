import type { EnrichmentQueueMessage, Env } from "./types";
import { enrichTender } from "./enrich";

import { handleDebugRetry } from "./debug-retry";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === "/_debug_retry") return handleDebugRetry(request, env);
    return new Response("Not found", { status: 404 });
  },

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
