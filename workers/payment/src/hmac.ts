async function hmacSha256Hex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signPayload(encryptionPassword: string, rawBody: string): Promise<string> {
  return hmacSha256Hex(encryptionPassword, rawBody);
}

// Comparaison en temps constant — protège contre les attaques temporelles (recommandé par
// la doc ChapChapPay : hmac.compare_digest / crypto.timingSafeEqual).
export async function verifySignature(encryptionPassword: string, rawBody: string, receivedSignature: string): Promise<boolean> {
  const expected = await hmacSha256Hex(encryptionPassword, rawBody);
  if (expected.length !== receivedSignature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ receivedSignature.charCodeAt(i);
  return diff === 0;
}
