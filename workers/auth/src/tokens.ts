function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateOpaqueToken(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}

// Code de vérification email à 6 chiffres (100000-999999) — tapé à la main par
// l'utilisateur, contrairement au lien remplacé (voir migrations/009).
export function generateVerificationCode(): string {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return (100000 + (value! % 900000)).toString();
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToHex(new Uint8Array(digest));
}
