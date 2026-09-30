// Web Push (notifications sur l'appareil), sans dépendance : chiffrement des messages (RFC 8291, aes128gcm) et signature VAPID
// (RFC 8292) avec Web Crypto, qui existe dans les workers. Écrit à la main parce que la bibliothèque `web-push` dépend de Node.

const enc = new TextEncoder();

export function b64uDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function b64uEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

export interface EncryptOptions {
  // Uniquement pour les tests (vecteur de la RFC 8291) : clé éphémère et sel imposés.
  ephemeral?: { publicRaw: Uint8Array; privateJwk: JsonWebKey };
  salt?: Uint8Array;
}

// Corps chiffré d'un message Web Push : en-tête (sel, taille d'enregistrement, clé publique du serveur) + texte chiffré.
export async function encryptPayload(plaintext: Uint8Array, uaPublicB64: string, authB64: string, options: EncryptOptions = {}): Promise<Uint8Array> {
  const uaPublic = b64uDecode(uaPublicB64);
  const authSecret = b64uDecode(authB64);

  let asPublic: Uint8Array;
  let asPrivate: CryptoKey;
  if (options.ephemeral) {
    asPublic = options.ephemeral.publicRaw;
    const jwk: JsonWebKey = options.ephemeral.privateJwk;
    asPrivate = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  } else {
    const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
    asPrivate = pair.privateKey;
  }
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));

  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, asPrivate, 256));

  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  // Un seul enregistrement : le texte suivi de l'octet 0x02 (dernier enregistrement).
  const padded = concat(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, padded));

  const header = concat(salt, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([asPublic.length]), asPublic); // rs = 4096
  return concat(header, cipher);
}

// En-tête Authorization VAPID : JWT ES256 signé avec la clé du serveur, valable 12 h, pour l'origine du service de push.
export async function vapidAuthorization(endpoint: string, privateJwk: JsonWebKey, publicKeyB64: string, subject: string, now = Date.now()): Promise<string> {
  const audience = new URL(endpoint).origin;
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64uEncode(enc.encode(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${b64uEncode(signature)}, k=${publicKeyB64}`;
}

export interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

// Envoie un message à un appareil. Renvoie "gone" quand l'abonnement n'existe plus (à supprimer), "ok" ou "error".
export async function sendWebPush(
  sub: PushSubscriptionRow,
  message: { title: string; body: string; url: string; tag?: string; icon?: string },
  vapid: { privateJwk: JsonWebKey; publicKey: string; subject: string }
): Promise<"ok" | "gone" | "error"> {
  try {
    const body = await encryptPayload(enc.encode(JSON.stringify(message)), sub.p256dh, sub.auth);
    const response = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidAuthorization(sub.endpoint, vapid.privateJwk, vapid.publicKey, vapid.subject),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "normal",
      },
      body,
    });
    if (response.status === 404 || response.status === 410) return "gone";
    return response.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}
