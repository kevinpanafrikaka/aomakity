import type { Env } from "../types";

export async function sendWhatsapp(env: Env, to: string, text: string): Promise<void> {
  const url = `${env.EVOLUTION_API_URL}/message/sendText/${env.EVOLUTION_INSTANCE}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: env.EVOLUTION_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ number: to, text }),
  });

  if (!response.ok) {
    throw new Error(`Evolution API : HTTP ${response.status} — ${await response.text()}`);
  }
}
