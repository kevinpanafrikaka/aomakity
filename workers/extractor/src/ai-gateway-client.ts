import type { Env } from "./types";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function ocrImage(env: Env, imageBytes: ArrayBuffer): Promise<string> {
  const imageBase64 = arrayBufferToBase64(imageBytes);
  const response = await env.AI_GATEWAY.fetch("https://internal/ocr-image", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64 }),
  });
  if (!response.ok) {
    throw new Error(`ai-gateway /ocr-image : HTTP ${response.status} — ${await response.text()}`);
  }
  const data = await response.json<{ text: string }>();
  return data.text;
}
