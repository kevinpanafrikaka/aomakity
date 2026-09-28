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
        message.retry();
      }
    }
  },
};
