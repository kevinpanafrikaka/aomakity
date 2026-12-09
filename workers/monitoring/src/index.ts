import type { Env } from "./types";
import { getHealth, getEvents, getStats } from "./routes";
import { runHealthChecks } from "./health-check";
import { handleTailEvents } from "./tail-handler";
import { checkTenderHealth } from "./tender-health";
import { checkCollectionStall } from "./collection-stall";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") return getHealth(env);
    if (request.method === "GET" && url.pathname === "/events") return getEvents(env, url);
    if (request.method === "GET" && url.pathname === "/stats") return getStats(env);

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    if (event.cron === "0 8 * * *") {
      await checkTenderHealth(env);
      return;
    }
    await runHealthChecks(env);
    // Une fois par heure (premier passage du cron */5 de chaque heure) : la collecte est-elle arrêtée ?
    if (new Date(event.scheduledTime).getUTCMinutes() < 5) {
      try {
        await checkCollectionStall(env);
      } catch (err) {
        console.log(JSON.stringify({ level: "error", worker: "monitoring", message: `collection-stall : ${String(err)}` }));
      }
    }
  },

  async tail(events: TraceItem[], env: Env): Promise<void> {
    await handleTailEvents(events, env);
  },
};
