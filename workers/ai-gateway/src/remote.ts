import type { AiResult, Env } from "./types";

// Renfort hébergé sur le compte Cloudflare Efficience Globale (workers/ai-gateway-ef) : le
// quota gratuit de Workers AI est par compte, donc quand celui de Makony est épuisé
// (AiError 4006) on emprunte le second. Appel HTTPS (pas de service binding entre comptes)
// protégé par un secret partagé. Désactivé tant que REMOTE_GATEWAY_URL/SECRET ne sont pas posés.
const TIMEOUT_MS = 25000;

export function remoteConfigured(env: Env): boolean {
  return Boolean(env.REMOTE_GATEWAY_URL && env.REMOTE_GATEWAY_SECRET);
}

async function callRemote<T>(env: Env, path: string, body: unknown): Promise<T> {
  const response = await fetch(`${env.REMOTE_GATEWAY_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.REMOTE_GATEWAY_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Gateway distant ${path} : HTTP ${response.status} — ${await response.text()}`);
  }
  return response.json<T>();
}

export async function callRemoteGenerate(env: Env, prompt: string): Promise<AiResult> {
  const data = await callRemote<{
    text: string;
    model: string;
    promptTokens: number | null;
    completionTokens: number | null;
  }>(env, "/generate", { prompt });
  if (!data.text) throw new Error("Gateway distant : réponse vide");
  return {
    text: data.text,
    model: `${data.model}@ef`,
    promptTokens: data.promptTokens,
    completionTokens: data.completionTokens,
  };
}

export async function callRemoteOcr(env: Env, imageBase64: string): Promise<string> {
  const data = await callRemote<{ text: string }>(env, "/ocr-image", { imageBase64 });
  return data.text;
}
