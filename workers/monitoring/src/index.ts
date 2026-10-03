import type { Env } from "./types";
import { getHealth, getEvents, getStats } from "./routes";
import { runHealthChecks } from "./health-check";
import { handleTailEvents } from "./tail-handler";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") return getHealth(env);
    if (request.method === "GET" && url.pathname === "/events") return getEvents(env, url);
    if (request.method === "GET" && url.pathname === "/stats") return getStats(env);

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },

  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    await runHealthChecks(env);
  },

  async tail(events: TraceItem[], env: Env): Promise<void> {
    await handleTailEvents(events, env);
  },
};
