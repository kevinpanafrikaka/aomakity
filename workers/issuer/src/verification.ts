import { fail, ok, readJson, text } from "./http";
import { orgOf, publicOrg } from "./orgs";
import type { Env, OrgRow, Viewer } from "./types";

// Vérification d'une organisation émettrice (26/12/2026, décision de Kevin) : un code envoyé à une adresse professionnelle,
// seule voie (la voie « documents » a été retirée le même jour pour un service plus rapide). Voir migrations/094.
//
// Règles posées avec Kevin :
// - adresses de messageries gratuites refusées pour la voie email (n'importe qui peut en créer une) ;
// - domaine de l'adresse = domaine du site officiel déclaré → validée tout de suite ; sinon examen manuel (24 h ouvrées) ;

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_DAY = 5;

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
    return fail(400, "free_mail", "Utilise une adresse au nom de ton organisation (pas Gmail, Yahoo, Outlook…). Sans adresse de ce type, écris à contact@aomakity.com.");
  }

  const today = new Date().toISOString().slice(0, 10);
  const sentToday = org.verify_codes_day === today ? org.verify_codes_sent : 0;
  if (sentToday >= MAX_CODES_PER_DAY) return fail(429, "too_many_codes", "Trop de codes envoyés aujourd'hui. Réessaie demain.");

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


