import { getContainer } from "@cloudflare/containers";
import type { SummaryContainer } from "./container";

export { SummaryContainer } from "./container";

interface Env {
  SUMMARY_CONTAINER: DurableObjectNamespace<SummaryContainer>;
  INTERNAL_SECRET: string; // même valeur que le secret INTERNAL_SECRET d'ai-gateway
}

// Lecture du prompt (jusqu'à ~6 000 jetons) à ~25 jetons/s sur 4 vCPU + écriture : 2 à 5 minutes dans le pire cas.
const TIMEOUT_MS = 290_000;

// Appelé uniquement par ai-gateway (service binding) : POST /generate {prompt, maxTokens?} → {text, model, promptTokens, completionTokens}.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "POST" || url.pathname !== "/generate") return new Response("Not found", { status: 404 });
    if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) return new Response("Unauthorized", { status: 401 });
    try {
      const stub = getContainer(env.SUMMARY_CONTAINER, "summary");
      return await stub.fetch(new Request("http://container/generate", { method: "POST", body: request.body, signal: AbortSignal.timeout(TIMEOUT_MS) }));
    } catch (error) {
      return Response.json({ ok: false, error: String(error).slice(0, 300) }, { status: 502 });
    }
  },
};
