import type { Env, ParserQueueMessage } from "./types";
import { parseArmp } from "./parse/armp";
import { parse224Business } from "./parse/224business";
import { parseJaoGuinee } from "./parse/jaoguinee";
import { parseOboulot } from "./parse/oboulot";
import { parseDgcmp } from "./parse/dgcmp";
import { parseJ360 } from "./parse/j360";
import { parseLeTravail224 } from "./parse/letravail224";
import { parsePubGuinee } from "./parse/pubguinee";
import { parseGuineeJobs } from "./parse/guineejobs";
import { parseEnabel } from "./parse/enabel";
import { parseTelemo } from "./parse/telemo";
import { parseEcowas } from "./parse/ecowas";
import { parseIsdb } from "./parse/isdb";
import { parseCmg } from "./parse/cmg";
import { parseOmvs } from "./parse/omvs";
import { parseEbid } from "./parse/ebid";
import { parsePress } from "./parse/press";
import { parseWorldBank } from "./parse/worldbank";

// Une source est traitée par le module de src/parse/ portant son id — même principe que
// COLLECTORS côté collector (src/index.ts).
const PARSERS: Record<string, (env: Env, message: ParserQueueMessage) => Promise<void>> = {
  src_armp: parseArmp,
  src_224business: parse224Business,
  src_jaoguinee: parseJaoGuinee,
  src_oboulot: parseOboulot,
  src_dgcmp: parseDgcmp,
  src_j360: parseJ360,
  src_letravail224: parseLeTravail224,
  src_pubguinee: parsePubGuinee,
  src_guineejobs: parseGuineeJobs,
  src_enabel: parseEnabel,
  src_telemo: parseTelemo,
  src_ecowas: parseEcowas,
  src_isdb: parseIsdb,
  src_cmg: parseCmg,
  src_omvs: parseOmvs,
  src_ebid: parseEbid,
  src_visionguinee: parsePress,
  src_guinee7: parsePress,
  src_guinee360: parsePress,
  src_lerevelateur224: parsePress,
  src_worldbank: parseWorldBank,
};

export default {
  // Les routes de rattrapage (_debug_backfill) ont été retirées le 30/09/2026 une fois les rattrapages terminés ; les fonctions
  // restent dans backfill.ts si un nouveau rattrapage est nécessaire (à rebrancher temporairement, puis retirer).
  async fetch(): Promise<Response> {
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
