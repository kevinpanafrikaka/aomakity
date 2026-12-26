import { fail, ok, readJson, text } from "./http";
import { orgOf, publicOrg } from "./orgs";
import type { Env, OrgRow, Viewer } from "./types";

// Vérification d'une organisation émettrice (26/12/2026, décision de Kevin) : au choix, un code envoyé à une adresse
// professionnelle, ou les documents officiels examinés à la main. Voir migrations/094-issuer-verification.sql.
//
// Règles posées avec Kevin :
// - adresses de messageries gratuites refusées pour la voie email (n'importe qui peut en créer une) ;
// - domaine de l'adresse = domaine du site officiel déclaré → validée tout de suite ; sinon examen manuel (24 h ouvrées) ;
// - le document n'est jamais publié : compartiment privé, ouvert seulement par l'admin.

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_DAY = 5;
const MAX_DOC_BYTES = 5 * 1024 * 1024;

const EMAIL = /^[^\s@]{1,64}@([^\s@]{1,190}\.[a-z]{2,24})$/i;

// Messageries gratuites : une adresse chez elles ne prouve pas qu'on appartient à une organisation.
const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.fr", "ymail.com", "rocketmail.com", "outlook.com", "outlook.fr",
  "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com",
  "gmx.com", "gmx.fr", "mail.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "yandex.com", "yandex.ru",
  "laposte.net", "orange.fr", "wanadoo.fr", "free.fr", "sfr.fr", "tutanota.com", "tuta.io", "mail.ru", "qq.com", "163.com",
]);

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
}

function randomHex(bytes = 8): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  const local = email.slice(0, at);
  const keep = local.length > 2 ? 2 : 1;
  return `${local.slice(0, keep)}${"•".repeat(Math.max(1, local.length - keep))}${email.slice(at)}`;
}

function siteHost(website: string | null): string | null {
  if (!website) return null;
  try {
    return new URL(website).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

// prenom@enabel.be avec le site enabel.be (ou guinee.enabel.be) : même domaine. Un domaine qui en contient un autre
// (enabel-guinee.com / enabel.be) ne compte pas.
export function sameDomain(emailDomain: string, host: string): boolean {
  const d = emailDomain.toLowerCase();
  return d === host || host.endsWith(`.${d}`) || d.endsWith(`.${host}`);
}

function lockedReason(org: OrgRow): Response | null {
  if (org.status === "approved") return fail(409, "already_verified", "Ton organisation est déjà vérifiée.");
  if (org.status === "suspended") return fail(403, "suspended", "Ton organisation est suspendue. Écris à contact@aomakity.com.");
  if (org.verify_submitted_at && org.status === "pending") {
    return fail(409, "under_review", "Ta demande est en cours d'examen. Tu recevras la réponse sous 24 h ouvrées.");
  }
  return null;
}

// Étape 1 de la voie email : envoyer un code.
export async function sendEmailCode(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return fail(404, "no_organisation", "Enregistre d'abord ton organisation.");
  const locked = lockedReason(org);
  if (locked) return locked;

  const parsed = await readJson<{ email?: unknown }>(request);
  if (!parsed.ok) return parsed.response;
  const email = text(parsed.data.email, 254)?.toLowerCase() ?? "";
  const match = EMAIL.exec(email);
  if (!match) return fail(400, "invalid_email", "Écris l'adresse email complète.");
  const domain = match[1]!.toLowerCase();
  if (FREE_MAIL.has(domain)) {
    return fail(400, "free_mail", "Utilise une adresse au nom de ton organisation (pas Gmail, Yahoo, Outlook…). Sans adresse de ce type, envoie tes documents.");
  }

  const today = new Date().toISOString().slice(0, 10);
  const sentToday = org.verify_codes_day === today ? org.verify_codes_sent : 0;
  if (sentToday >= MAX_CODES_PER_DAY) return fail(429, "too_many_codes", "Trop de codes envoyés aujourd'hui. Réessaie demain, ou envoie tes documents.");

  const code = generateCode();
  await env.DB.prepare(
    `UPDATE issuer_orgs SET verify_email = ?, verify_email_confirmed = 0, verify_code_hash = ?, verify_code_expires = ?, verify_code_attempts = 0,
       verify_codes_day = ?, verify_codes_sent = ?, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(email, await sha256(`${org.id}:${email}:${code}`), new Date(Date.now() + CODE_TTL_MS).toISOString(), today, sentToday + 1, org.id)
    .run();

  const sent = await env.NOTIFICATION.fetch("https://internal/internal/send-issuer-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code, orgName: org.name }),
  }).catch(() => null);
  if (!sent?.ok) {
    await env.DB.prepare(`UPDATE issuer_orgs SET verify_code_hash = NULL WHERE id = ?`).bind(org.id).run();
    return fail(502, "send_failed", "Impossible d'envoyer le code pour le moment. Réessaie dans un instant.");
  }
  const host = siteHost(org.website);
  return ok({ maskedEmail: maskEmail(email), expiresInSeconds: CODE_TTL_MS / 1000, matchesWebsite: host ? sameDomain(domain, host) : false });
}

// Étape 2 de la voie email : le code reçu. Domaine = site officiel → vérifiée tout de suite ; sinon examen manuel.
export async function confirmEmailCode(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return fail(404, "no_organisation", "Enregistre d'abord ton organisation.");
  const locked = lockedReason(org);
  if (locked) return locked;
  const parsed = await readJson<{ code?: unknown }>(request);
  if (!parsed.ok) return parsed.response;
  const code = typeof parsed.data.code === "string" ? parsed.data.code.trim() : "";
  if (!/^\d{6}$/.test(code)) return fail(400, "bad_request", "Écris le code à 6 chiffres.");

  const invalid = () => fail(401, "invalid_code", "Code invalide ou expiré. Demande un nouveau code.");
  if (!org.verify_email || !org.verify_code_hash || !org.verify_code_expires) return invalid();
  if (Date.parse(org.verify_code_expires) < Date.now() || org.verify_code_attempts >= MAX_CODE_ATTEMPTS) return invalid();
  if ((await sha256(`${org.id}:${org.verify_email}:${code}`)) !== org.verify_code_hash) {
    await env.DB.prepare(`UPDATE issuer_orgs SET verify_code_attempts = verify_code_attempts + 1 WHERE id = ?`).bind(org.id).run();
    return invalid();
  }

  const domain = org.verify_email.split("@")[1] ?? "";
  const host = siteHost(org.website);
  const automatic = host !== null && sameDomain(domain, host);
  // Le code est brûlé dans la même requête (un double envoi ne valide pas deux fois).
  const done = await env.DB.prepare(
    automatic
      ? `UPDATE issuer_orgs SET verify_code_hash = NULL, verify_email_confirmed = 1, verify_method = 'email', verify_submitted_at = datetime('now'),
           status = 'approved', verified_at = datetime('now'), reviewed_at = datetime('now'), review_note = NULL, updated_at = datetime('now')
         WHERE id = ? AND verify_code_hash IS NOT NULL`
      : `UPDATE issuer_orgs SET verify_code_hash = NULL, verify_email_confirmed = 1, verify_method = 'email', verify_submitted_at = datetime('now'),
           status = 'pending', review_note = NULL, updated_at = datetime('now')
         WHERE id = ? AND verify_code_hash IS NOT NULL`
  )
    .bind(org.id)
    .run();
  if (!done.meta.changes) return invalid();
  const updated = await orgOf(env, viewer.userId);
  return ok({ outcome: automatic ? "verified" : "under_review", organisation: updated ? publicOrg(updated) : null });
}

// Type réel d'après les premiers octets (jamais le type annoncé). Pas de SVG.
function detectDocument(bytes: Uint8Array): { ext: string; type: string } | null {
  const at = (i: number, ...b: number[]) => b.every((v, k) => bytes[i + k] === v);
  if (bytes.length > 8 && at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: "pdf", type: "application/pdf" };
  if (bytes.length > 12 && at(0, 0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (bytes.length > 3 && at(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (bytes.length > 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", type: "image/webp" };
  return null;
}

// Voie document : un fichier (RCCM, ou agrément / acte de création) + numéro, et le NIF s'il existe. Examen manuel.
export async function submitDocument(request: Request, env: Env, viewer: Viewer): Promise<Response> {
  const org = await orgOf(env, viewer.userId);
  if (!org) return fail(404, "no_organisation", "Enregistre d'abord ton organisation.");
  const locked = lockedReason(org);
  if (locked) return locked;
  if (Number(request.headers.get("Content-Length") ?? "0") > MAX_DOC_BYTES + 64 * 1024) return fail(413, "too_large", "Document trop lourd (5 Mo maximum).");

  const form = await request.formData().catch(() => null);
  const entry = form?.get("file") as unknown;
  const file = entry as { size: number; arrayBuffer(): Promise<ArrayBuffer> } | null;
  if (!form || !file || typeof entry !== "object" || typeof file.arrayBuffer !== "function") return fail(400, "bad_request", "Ajoute le document.");
  if (file.size === 0) return fail(400, "bad_request", "Document vide.");
  if (file.size > MAX_DOC_BYTES) return fail(413, "too_large", "Document trop lourd (5 Mo maximum).");

  const regNumber = text(form.get("regNumber"), 60);
  if (!regNumber || regNumber.length < 4 || !/\d/.test(regNumber)) {
    return fail(400, "reg_required", "Indique le numéro RCCM (ou le numéro d'agrément, la référence de l'acte de création).");
  }
  const nif = text(form.get("nif"), 40)?.toUpperCase() ?? null;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectDocument(bytes);
  if (!kind) return fail(400, "bad_format", "Format non pris en charge : envoie un PDF, ou une photo JPEG, PNG ou WebP.");

  const key = `verifications/${org.id}/${randomHex()}.${kind.ext}`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: kind.type } });
  const previous = org.verify_doc_key;
  await env.DB.prepare(
    `UPDATE issuer_orgs SET verify_method = 'document', verify_submitted_at = datetime('now'), verify_doc_key = ?, verify_doc_type = ?,
       verify_reg_number = ?, nif = COALESCE(?, nif), status = 'pending', review_note = NULL, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(key, kind.type, regNumber, nif, org.id)
    .run();
  if (previous && previous !== key) await env.FILES.delete(previous).catch(() => undefined);
  const updated = await orgOf(env, viewer.userId);
  return ok({ outcome: "under_review", organisation: updated ? publicOrg(updated) : null });
}

// Administration : ouvrir le document d'une demande (protégé par api-gateway, requireAdmin).
export async function adminDocument(env: Env, orgId: string): Promise<Response> {
  const org = await env.DB.prepare(`SELECT verify_doc_key, verify_doc_type FROM issuer_orgs WHERE id = ?`)
    .bind(orgId)
    .first<{ verify_doc_key: string | null; verify_doc_type: string | null }>();
  if (!org?.verify_doc_key) return fail(404, "not_found", "Aucun document pour cette organisation.");
  const object = await env.FILES.get(org.verify_doc_key);
  if (!object) return fail(404, "not_found", "Document introuvable.");
  return new Response(object.body, {
    headers: { "Content-Type": org.verify_doc_type ?? "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
