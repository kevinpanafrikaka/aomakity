import type { AuthedUser, Env } from "./types";

// Vérification de l'entreprise (27/12/2026, décision de Kevin) : deux conditions, rien d'autre.
//   1. un site web déclaré dans « Mon entreprise » (kevin.com) ;
//   2. une adresse email sur ce même domaine (prenom@kevin.com), confirmée par un code à 6 chiffres.
// Pas de document, pas d'examen manuel : une adresse sur un autre domaine est refusée. Voir migrations/094.

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_DAY = 5;

const EMAIL = /^[^\s@]{1,64}@([^\s@]{1,190}\.[a-z]{2,24})$/i;

// Un site hébergé chez un réseau social ou une messagerie ne prouve pas qu'on possède un domaine.
const NOT_A_COMPANY_DOMAIN = new Set([
  "facebook.com", "fb.com", "linkedin.com", "x.com", "twitter.com", "instagram.com", "tiktok.com", "youtube.com",
  "wa.me", "whatsapp.com", "google.com", "sites.google.com", "wixsite.com", "blogspot.com", "wordpress.com",
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.fr", "ymail.com", "rocketmail.com", "outlook.com", "outlook.fr",
  "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com", "icloud.com", "me.com", "mac.com", "aol.com",
  "gmx.com", "gmx.fr", "mail.com", "proton.me", "protonmail.com", "pm.me", "zoho.com", "yandex.com", "yandex.ru",
  "laposte.net", "orange.fr", "wanadoo.fr", "free.fr", "sfr.fr", "tutanota.com", "tuta.io", "mail.ru", "qq.com", "163.com",
]);

interface VerifyRow {
  id: string;
  name: string;
  website: string | null;
  domain_verified_at: string | null;
  domain_verified_email: string | null;
  verify_email: string | null;
  verify_code_hash: string | null;
  verify_code_expires: string | null;
  verify_code_attempts: number;
  verify_codes_day: string | null;
  verify_codes_sent: number;
}

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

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

// kevin.com pour https://www.kevin.com/contact. null si le site n'est pas un domaine d'entreprise.
export function companyDomain(website: string | null): string | null {
  if (!website) return null;
  let host: string;
  try {
    host = new URL(website).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!host.includes(".")) return null;
  for (const blocked of NOT_A_COMPANY_DOMAIN) {
    if (host === blocked || host.endsWith(`.${blocked}`)) return null;
  }
  return host;
}

// prenom@kevin.com pour kevin.com, ou prenom@guinee.kevin.com, ou prenom@kevin.com pour le site guinee.kevin.com.
// Un domaine qui en contient seulement un autre (kevin-guinee.com pour kevin.com) ne compte pas.
export function sameDomain(emailDomain: string, host: string): boolean {
  const d = emailDomain.toLowerCase();
  return d === host || d.endsWith(`.${host}`) || host.endsWith(`.${d}`);
}

export interface CompanyVerification {
  verified: boolean;
  verifiedAt: string | null;
  email: string | null; // adresse confirmée, masquée
  domain: string | null; // domaine attendu (celui du site), null si pas de site utilisable
  hasWebsite: boolean;
}

export function verificationOf(row: { website: string | null; domain_verified_at: string | null; domain_verified_email: string | null }): CompanyVerification {
  return {
    verified: row.domain_verified_at !== null,
    verifiedAt: row.domain_verified_at,
    email: row.domain_verified_email ? maskEmail(row.domain_verified_email) : null,
    domain: companyDomain(row.website),
    hasWebsite: row.website !== null,
  };
}

async function readRow(env: Env, companyId: string): Promise<VerifyRow | null> {
  return env.DB.prepare(
    `SELECT id, name, website, domain_verified_at, domain_verified_email, verify_email, verify_code_hash, verify_code_expires,
            verify_code_attempts, verify_codes_day, verify_codes_sent
     FROM companies WHERE id = ?`
  )
    .bind(companyId)
    .first<VerifyRow>();
}

export async function isCompanyVerified(env: Env, companyId: string): Promise<boolean> {
  const row = await env.DB.prepare(`SELECT domain_verified_at FROM companies WHERE id = ?`).bind(companyId).first<{ domain_verified_at: string | null }>();
  return Boolean(row?.domain_verified_at);
}

// Étape 1 : l'adresse doit être sur le domaine du site ; on y envoie un code.
export async function sendCompanyCode(env: Env, auth: AuthedUser, body: { email?: unknown }): Promise<Response> {
  const row = await readRow(env, auth.companyId);
  if (!row) return fail(404, "not_found", "Entreprise introuvable.");
  if (row.domain_verified_at) return fail(409, "already_verified", "Ton entreprise est déjà vérifiée.");
  if (!row.website) return fail(400, "no_website", "Ajoute d'abord le site web de ton entreprise.");
  const host = companyDomain(row.website);
  if (!host) {
    return fail(400, "website_not_eligible", "Le site déclaré doit être le site de ton entreprise (pas une page Facebook, LinkedIn ou une messagerie).");
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const match = EMAIL.exec(email);
  if (!match) return fail(400, "invalid_email", "Écris l'adresse email complète.");
  if (!sameDomain(match[1]!, host)) {
    return fail(400, "domain_mismatch", `L'adresse doit se terminer par @${host}, le domaine de ton site.`);
  }

  const today = new Date().toISOString().slice(0, 10);
  const sentToday = row.verify_codes_day === today ? row.verify_codes_sent : 0;
  if (sentToday >= MAX_CODES_PER_DAY) return fail(429, "too_many_codes", "Trop de codes envoyés aujourd'hui. Réessaie demain.");

  const code = generateCode();
  await env.DB.prepare(
    `UPDATE companies SET verify_email = ?, verify_code_hash = ?, verify_code_expires = ?, verify_code_attempts = 0,
       verify_codes_day = ?, verify_codes_sent = ? WHERE id = ?`
  )
    .bind(email, await sha256(`${row.id}:${email}:${code}`), new Date(Date.now() + CODE_TTL_MS).toISOString(), today, sentToday + 1, row.id)
    .run();

  const sent = await env.NOTIFICATION.fetch("https://notification/send-company-code", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, code, companyName: row.name }),
  }).catch(() => null);
  if (!sent?.ok) {
    await env.DB.prepare(`UPDATE companies SET verify_code_hash = NULL WHERE id = ?`).bind(row.id).run();
    return fail(502, "send_failed", "Impossible d'envoyer le code pour le moment. Réessaie dans un instant.");
  }
  return Response.json({ ok: true, maskedEmail: maskEmail(email), expiresInSeconds: CODE_TTL_MS / 1000 });
}

// Étape 2 : le bon code vérifie l'entreprise.
export async function confirmCompanyCode(env: Env, auth: AuthedUser, body: { code?: unknown }): Promise<Response> {
  const row = await readRow(env, auth.companyId);
  if (!row) return fail(404, "not_found", "Entreprise introuvable.");
  if (row.domain_verified_at) return fail(409, "already_verified", "Ton entreprise est déjà vérifiée.");
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^\d{6}$/.test(code)) return fail(400, "invalid_request", "Écris le code à 6 chiffres.");

  const invalid = () => fail(401, "invalid_code", "Code invalide ou expiré. Demande un nouveau code.");
  if (!row.verify_email || !row.verify_code_hash || !row.verify_code_expires) return invalid();
  if (Date.parse(row.verify_code_expires) < Date.now() || row.verify_code_attempts >= MAX_CODE_ATTEMPTS) return invalid();
  if ((await sha256(`${row.id}:${row.verify_email}:${code}`)) !== row.verify_code_hash) {
    await env.DB.prepare(`UPDATE companies SET verify_code_attempts = verify_code_attempts + 1 WHERE id = ?`).bind(row.id).run();
    return invalid();
  }
  // Le site a pu changer entre l'envoi et la saisie : on revérifie le domaine.
  const host = companyDomain(row.website);
  if (!host || !sameDomain(row.verify_email.split("@")[1] ?? "", host)) {
    await env.DB.prepare(`UPDATE companies SET verify_code_hash = NULL WHERE id = ?`).bind(row.id).run();
    return fail(400, "domain_mismatch", "Le site de ton entreprise a changé : demande un nouveau code.");
  }

  // Le code est brûlé dans la même requête : un double envoi ne valide pas deux fois.
  const done = await env.DB.prepare(
    `UPDATE companies SET domain_verified_at = datetime('now'), domain_verified_email = verify_email, verify_code_hash = NULL
     WHERE id = ? AND verify_code_hash IS NOT NULL`
  )
    .bind(row.id)
    .run();
  if (!done.meta.changes) return invalid();

  // Prévient l'administrateur (nom + domaine). Un email raté n'annule jamais la vérification.
  const alert = await env.NOTIFICATION.fetch("https://notification/send-company-verified", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: row.name, domain: host, email: row.verify_email, companyId: row.id }),
  }).catch(() => null);
  if (!alert?.ok) console.error(JSON.stringify({ level: "error", message: "email « entreprise vérifiée » non envoyé", companyId: row.id, status: alert?.status ?? null }));

  const updated = await readRow(env, row.id);
  return Response.json({ ok: true, verification: updated ? verificationOf(updated) : null });
}
