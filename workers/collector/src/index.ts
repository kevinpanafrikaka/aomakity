import type { Env, Source } from "./types";
import { collectArmp } from "./sources/armp";
import { collect224Business } from "./sources/224business";
import { collectJaoGuinee } from "./sources/jaoguinee";
import { collectOboulot } from "./sources/oboulot";
import { collectDgcmp } from "./sources/dgcmp";
import { collectJ360 } from "./sources/j360";
import { collectTelemo } from "./sources/telemo";
import { collectLeTravail224 } from "./sources/letravail224";
import { collectPubGuinee } from "./sources/pubguinee";
import { collectGuineeJobs } from "./sources/guineejobs";
import { collectEnabel } from "./sources/enabel";
import { collectEcowas } from "./sources/ecowas";
import { collectIsdb } from "./sources/isdb";
import { collectCmg } from "./sources/cmg";
import { collectOmvs } from "./sources/omvs";
import { collectEbid } from "./sources/ebid";
import { collectVisionGuinee, collectGuinee7, collectGuinee360, collectLeRevelateur224 } from "./sources/press";
import { collectWorldBank } from "./sources/worldbank";
import { collectIati } from "./sources/iati";
import { listSources } from "./handlers/listSources";
import { toggleSource } from "./handlers/toggleSource";
import { ensureSourceProfile } from "./ensure-profile";

// Une source est traitée par le module de src/sources/ portant son id (voir
// migrations/002-tenders.sql + les seeds ajoutés en septembre 2026).
const COLLECTORS: Record<string, (env: Env, source: Source) => Promise<void>> = {
  src_armp: collectArmp,
  src_224business: collect224Business,
  src_jaoguinee: collectJaoGuinee,
  src_oboulot: collectOboulot,
  src_dgcmp: collectDgcmp,
  src_j360: collectJ360,
  src_telemo: collectTelemo,
  src_letravail224: collectLeTravail224,
  src_pubguinee: collectPubGuinee,
  src_guineejobs: collectGuineeJobs,
  src_enabel: collectEnabel,
  src_ecowas: collectEcowas,
  src_isdb: collectIsdb,
  src_cmg: collectCmg,
  src_omvs: collectOmvs,
  src_ebid: collectEbid,
  src_visionguinee: collectVisionGuinee,
  src_guinee7: collectGuinee7,
  src_guinee360: collectGuinee360,
  src_lerevelateur224: collectLeRevelateur224,
  src_worldbank: collectWorldBank,
  src_iati: collectIati,
};

async function runActiveSources(env: Env): Promise<void> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM sources WHERE active = 1"
  ).all<Source>();

  for (const source of results) {
    try {
      await ensureSourceProfile(env, source);
    } catch (err) {
      console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: `fiche source : ${String(err)}` }));
    }
    const collect = COLLECTORS[source.id];
    if (!collect) continue; // source configurée en base mais pas encore de module collecteur

    try {
      await collect(env, source);
      await env.DB.prepare("UPDATE sources SET last_success_at = datetime('now') WHERE id = ?")
        .bind(source.id)
        .run();
    } catch (err) {
      await env.DB.prepare("UPDATE sources SET last_error_at = datetime('now') WHERE id = ?")
        .bind(source.id)
        .run();
      console.log(JSON.stringify({ level: "error", worker: "collector", source: source.id, message: String(err) }));
    }
  }
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runActiveSources(env));
  },

  // Interface admin interne — api-gateway forwardera ici /api/admin/sources (§7.5).
  // Contrat attendu : GET /sources, PUT /sources/:id.
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);

    if (request.method === "GET" && parts[0] === "sources" && parts.length === 1) {
      return listSources(env);
    }
    const sourceId = parts[1];
    if (request.method === "PUT" && parts[0] === "sources" && parts.length === 2 && sourceId) {
      return toggleSource(env, sourceId);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
