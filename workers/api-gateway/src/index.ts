import type { Env } from "./types";
import { matchRoute } from "./router";
import { proxyRequest } from "./proxy";
import { isAdminAuthorized } from "./admin-guard";
import { handlePreflight, isForbiddenOrigin, withCors } from "./cors";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") return handlePreflight(request, env);

    if (isForbiddenOrigin(request, env)) {
      return withCors(Response.json({ ok: false, error: { code: "forbidden_origin", message: "Origine non autorisée" } }, { status: 403 }), request, env);
    }

    const url = new URL(request.url);
    const match = matchRoute(env, url.pathname);

    if (!match) {
      return withCors(Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 }), request, env);
    }

    if (match.requireAdmin && !(await isAdminAuthorized(request, env))) {
      return withCors(Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 }), request, env);
    }

    const response = await proxyRequest(request, match.service, match.path);
    return withCors(response, request, env);
  },
};
