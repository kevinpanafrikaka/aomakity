import type { Env, InitiateRequest } from "./types";
import { authenticate } from "./auth-middleware";
import { initiate } from "./initiate";
import { getStatus } from "./status";
import { handleWebhook } from "./webhook";
import { parseJsonBody } from "./parse-json";

function unauthorized(): Response {
  return Response.json({ ok: false, error: { code: "unauthorized", message: "Non authentifié" } }, { status: 401 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/webhooks/chapchappay") {
      return handleWebhook(env, request);
    }

    if (request.method === "POST" && url.pathname === "/initiate") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const parsed = await parseJsonBody<InitiateRequest>(request);
      if (!parsed.ok) return parsed.response;
      return initiate(env, auth, parsed.data);
    }

    if (request.method === "GET" && url.pathname === "/status") {
      const auth = await authenticate(request, env);
      if (!auth) return unauthorized();
      const transactionId = url.searchParams.get("transactionId");
      if (!transactionId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "transactionId requis" } }, { status: 400 });
      }
      return getStatus(env, auth, transactionId);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
