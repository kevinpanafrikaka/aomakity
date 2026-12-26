import type { AuthedUser, Env } from "./types";

// Photo de profil (utilisateur) et logo (entreprise), stockés dans le bucket R2 makony-media.
// Le navigateur redimensionne l'image (carré ~256 px) avant l'envoi ; le serveur revalide tout : taille, et type réel
// d'après les premiers octets (jamais le Content-Type annoncé). Pas de SVG (peut contenir du script).
const MAX_BYTES = 512 * 1024;

type Target = "avatar" | "logo" | "cover";

function detectImage(bytes: Uint8Array): { ext: "png" | "jpg" | "webp"; type: string } | null {
  if (bytes.length > 12 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { ext: "png", type: "image/png" };
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (
    bytes.length > 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { ext: "webp", type: "image/webp" };
  }
  return null;
}

function bad(message: string, status = 400): Response {
  return Response.json({ ok: false, error: { code: "invalid_request", message } }, { status });
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Table, colonne et dossier selon la cible : l'avatar appartient à l'utilisateur, le logo à son entreprise.
function locate(auth: AuthedUser, target: Target) {
  if (target === "avatar") return { table: "users", column: "avatar_key", id: auth.userId, folder: `avatars/users/${auth.userId}` };
  // Logo et image de couverture (26/12/2026) appartiennent à l'entreprise, dans le même dossier.
  return { table: "companies", column: target === "cover" ? "cover_key" : "logo_key", id: auth.companyId, folder: `avatars/companies/${auth.companyId}` };
}

export async function uploadImage(request: Request, env: Env, auth: AuthedUser, target: Target): Promise<Response> {
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BYTES) return bad("Image trop lourde (500 Ko maximum)", 413);

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length === 0) return bad("Image vide");
  if (bytes.length > MAX_BYTES) return bad("Image trop lourde (500 Ko maximum)", 413);
  const kind = detectImage(bytes);
  if (!kind) return bad("Format non pris en charge : utilise une image JPEG, PNG ou WebP");

  const where = locate(auth, target);
  const previous = await env.DB.prepare(`SELECT ${where.column} AS key FROM ${where.table} WHERE id = ?`).bind(where.id).first<{ key: string | null }>();

  const key = `${where.folder}/${randomId()}.${kind.ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: kind.type } });
  await env.DB.prepare(`UPDATE ${where.table} SET ${where.column} = ? WHERE id = ?`).bind(key, where.id).run();
  if (previous?.key) await env.MEDIA.delete(previous.key);

  return Response.json({ ok: true, key });
}

export async function deleteImage(env: Env, auth: AuthedUser, target: Target): Promise<Response> {
  const where = locate(auth, target);
  const previous = await env.DB.prepare(`SELECT ${where.column} AS key FROM ${where.table} WHERE id = ?`).bind(where.id).first<{ key: string | null }>();
  await env.DB.prepare(`UPDATE ${where.table} SET ${where.column} = NULL WHERE id = ?`).bind(where.id).run();
  if (previous?.key) await env.MEDIA.delete(previous.key);
  return Response.json({ ok: true });
}

// Les logos des fiches acheteurs (buyers/<slug>/<hash>.ext) sont posés par un script, jamais par un utilisateur.
// Lecture publique (les images de profil s'affichent dans <img>). Les clés contiennent un identifiant aléatoire :
// changer d'image change l'adresse, donc cache d'un an sans risque.
const KEY_PATTERN = /^avatars\/(users|companies)\/[A-Za-z0-9-]{8,64}\/[a-f0-9]{16}\.(png|jpg|webp)$|^(buyers|firms)\/[a-z0-9-]{2,80}\/[a-f0-9]{16}\.(png|jpg|webp)$/;

export async function serveMedia(env: Env, key: string): Promise<Response> {
  if (!KEY_PATTERN.test(key)) return new Response("Introuvable", { status: 404 });
  const object = await env.MEDIA.get(key);
  if (!object) return new Response("Introuvable", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      "Cross-Origin-Resource-Policy": "cross-origin",
    },
  });
}
