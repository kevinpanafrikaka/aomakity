import type { Env } from "./types";

export type OcrImageMime = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

export async function ocrImage(env: Env, image: Uint8Array, mime: OcrImageMime): Promise<string> {
  // Buffer.toString("base64") est natif (nodejs_compat) : une boucle JS sur un JPEG de plusieurs
  // centaines de Ko coûterait bien plus de calcul.
  const imageBase64 = Buffer.from(image).toString("base64");

  const response = await env.AI_GATEWAY.fetch("https://internal/ocr-image", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.INTERNAL_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ imageBase64, mime }),
  });

  if (!response.ok) {
    throw new Error(`ai-gateway /ocr-image : HTTP ${response.status} — ${await response.text()}`);
  }

  const data = await response.json<{ text: string }>();
  return data.text;
}
