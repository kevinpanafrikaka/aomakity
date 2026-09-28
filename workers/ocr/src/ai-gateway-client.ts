import type { Env } from "./types";

export async function ocrImage(env: Env, screenshot: Buffer): Promise<string> {
  const imageBase64 = screenshot.toString("base64");

  const response = await env.AI_GATEWAY.fetch("https://internal/ocr-image", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.INTERNAL_SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ imageBase64 }),
  });

  if (!response.ok) {
    throw new Error(`ai-gateway /ocr-image : HTTP ${response.status} — ${await response.text()}`);
  }

  const data = await response.json<{ text: string }>();
  return data.text;
}
