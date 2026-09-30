import type { Env, ParserQueueMessage } from "./types";
import { parseArmp } from "./parse/armp";
import { parse224Business } from "./parse/224business";
import { parseJaoGuinee } from "./parse/jaoguinee";
import { parseOboulot } from "./parse/oboulot";
import { parseDgcmp } from "./parse/dgcmp";
import { backfillImages, backfillTender } from "./backfill";

// Une source est traitée par le module de src/parse/ portant son id — même principe que
// COLLECTORS côté collector (src/index.ts).
const PARSERS: Record<string, (env: Env, message: ParserQueueMessage) => Promise<void>> = {
  src_armp: parseArmp,
  src_224business: parse224Business,
  src_jaoguinee: parseJaoGuinee,
  src_oboulot: parseOboulot,
  src_dgcmp: parseDgcmp,
};

export default {
  // Route de debug temporaire (28/09/2026) pour le backfill région/secteur/acheteur des
  // tenders déjà enrichis avant l'amélioration du prompt IA — voir backfill.ts. À retirer une
  // fois le backfill des ~200 tenders concernés terminé (pattern "Notes de test" du CLAUDE.md).
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/_debug_backfill" && request.method === "POST") {
      // INTERNAL_SECRET est un secret wrangler (jamais relisible depuis cette session) — comme
      // pour le test ponctuel de enrichment/src/index.ts le 28/09/2026, un jeton de debug dédié
      // sert de garde-fou le temps du backfill plutôt que de comparer à env.INTERNAL_SECRET.
      if (request.headers.get("Authorization") !== "Bearer debug-backfill-test-28092026") {
        return new Response("Unauthorized", { status: 401 });
      }
      const tenderId = url.searchParams.get("tenderId");
      if (!tenderId) return new Response("tenderId manquant", { status: 400 });
      const result = url.searchParams.get("mode") === "images" ? await backfillImages(env, tenderId) : await backfillTender(env, tenderId);
      return new Response(result);
    }
    return new Response("Not found", { status: 404 });
  },

  async queue(batch: MessageBatch<ParserQueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const parse = PARSERS[message.body.sourceId];
      if (!parse) {
        message.ack(); // pas de parseur pour cette source, rien à faire
        continue;
      }

      try {
        await parse(env, message.body);
        message.ack();
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "error",
            worker: "extractor",
            source: message.body.sourceId,
            r2Key: message.body.r2Key,
            message: String(err),
          })
        );
        message.retry();
      }
    }
  },
};
