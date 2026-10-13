import type { AuthedUser, Env } from "./types";

// Vérification d'une Page entreprise (13/10/2026, décisions de Kevin — voir migrations/077-page-claims.sql).
// Voie Telemo : la personne tape l'email enregistré chez Telemo pour cette entreprise (3 essais ratés, puis blocage
// 24 h), un code à 6 chiffres part à cet email réel (10 min, 5 essais). Voie document : entreprise absente de Telemo,
// document RCCM envoyé, revu à la main dans l'admin, jamais affiché publiquement. Un seul badge vert dans les deux cas.

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_GUESSES = 3;
const GUESS_LOCK_MS = 24 * 60 * 60 * 1000;
const MAX_FAILED_PER_DAY = 10; // tous essais ratés confondus : empêche de tester l'email de nombreuses entreprises
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 3; // codes envoyés à une même entreprise par une même personne
const MAX_DOCUMENTS_PER_DAY = 3;
const MAX_DOC_BYTES = 5 * 1024 * 1024;

function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ ok: false, error: { code, message }, ...extra }, { status });
}

class ClaimError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
  }
}

const normalizeEmail = (value: string) => value.trim().toLowerCase();

// « kevinkandet05@gmail.com » -> « xxxxxxxxxxx05@gmail.com » : tout sauf les 2 derniers caractères avant l'@.
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  const local = email.slice(0, at);
  const keep = local.length > 2 ? 2 : 1;
  return `${"x".repeat(local.length - keep)}${local.slice(-keep)}${email.slice(at)}`;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
}

function randomHex(bytes = 8): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function initialsOf(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 1);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? name).slice(0, 2)).toUpperCase();
}

// Même règle que company-lookup / firms.ts, pour classer une entreprise de l'annuaire qui n'a pas encore de fiche.
function guessRegistryKind(name: string): "groupement" | "association" | "public" | "entreprise" {
  const upper = name.toUpperCase();
  if (upper.startsWith("GROUPEMENT")) return "groupement";
  if (/ASSOCIATION|ONG |FEDERATION|COOP[ÉE]RATIVE|FONDATION/.test(upper)) return "association";
  if (upper.startsWith("MINISTERE") || upper.startsWith("MINISTÈRE") || upper.includes("DIRECTION NATIONALE")) return "public";
  return "entreprise";
}

interface Declared {
  name: string;
  regNumber: string;
  nif: string | null;
  orgType: string | null;
  website: string | null;
  city: string | null;
}

// Rend la fiche publique et gérée par la personne (« Page »). Fiche existante (liée au registre ou choisie) : mise à
// jour atomique (WHERE claimed_by IS NULL) ; sinon une nouvelle fiche est créée, avec l'URL du registre si l'entreprise
// y figure (la fiche inscrite garde donc la même adresse avant et après).
async function publishPage(
  env: Env,
  userId: string,
  target: { registryId: string | null; firmId: string | null },
  declared: Declared | null,
  fallbackName: string
): Promise<{ firmId: string; slug: string }> {
  const owned = await env.DB.prepare(`SELECT id FROM firms WHERE claimed_by = ?`).bind(userId).first();
  if (owned) throw new ClaimError(409, "already_has_page", "Tu gères déjà une Page. Pour l'instant, une personne gère une seule Page.");

  const registry = target.registryId
    ? await env.DB.prepare(`SELECT id, name, reg_key, firm_id FROM company_registry WHERE id = ?`).bind(target.registryId).first<{ id: string; name: string; reg_key: string; firm_id: string | null }>()
    : null;
  if (target.registryId && !registry) throw new ClaimError(404, "not_found", "Entreprise introuvable");

  const firmId = target.firmId ?? registry?.firm_id ?? null;
  if (firmId) {
    const firm = await env.DB.prepare(`SELECT id, slug, kind FROM firms WHERE id = ?`).bind(firmId).first<{ id: string; slug: string; kind: string }>();
    if (!firm) throw new ClaimError(404, "not_found", "Fiche introuvable");
    if (firm.kind === "personne") throw new ClaimError(409, "not_claimable", "Cette fiche ne peut pas être réclamée.");
    const res = await env.DB.prepare(
      `UPDATE firms SET claimed_by = ?, managed_by = 'owner', verified = 1, profile_public = 1, needs_review = 0 WHERE id = ? AND claimed_by IS NULL`
    )
      .bind(userId, firm.id)
      .run();
    if (!res.meta.changes) throw new ClaimError(409, "already_managed", "Cette Page est déjà gérée par quelqu'un d'autre.");
    return { firmId: firm.id, slug: firm.slug };
  }

  const name = registry?.name ?? declared?.name ?? fallbackName;
  const base = (registry ? registry.reg_key.toLowerCase() : slugify(name)) || "entreprise";
  let slug = base;
  for (let i = 2; i < 12 && (await env.DB.prepare(`SELECT 1 FROM firms WHERE slug = ?`).bind(slug).first()); i++) slug = `${base}-${i}`;
  const id = `firm_${slug}`;
  const kind = registry ? guessRegistryKind(name) : declared?.orgType === "association" ? "association" : "entreprise";
  const res = await env.DB.prepare(
    `INSERT OR IGNORE INTO firms (id, slug, name, kind, origin, website, initials, verified, managed_by, claimed_by, profile_public, needs_review)
     VALUES (?, ?, ?, ?, 'nationale', ?, ?, 1, 'owner', ?, 1, 0)`
  )
    .bind(id, slug, name, kind, declared?.website ?? null, initialsOf(name), userId)
    .run();
  if (!res.meta.changes) throw new ClaimError(409, "conflict", "Réessaie dans un instant.");
  if (registry) await env.DB.prepare(`UPDATE company_registry SET firm_id = ? WHERE id = ? AND firm_id IS NULL`).bind(id, registry.id).run();
  return { firmId: id, slug };
}

function errorResponse(err: unknown): Response {
  if (err instanceof ClaimError) return fail(err.status, err.code, err.message);
  throw err;
}

// ─── Voie Telemo ──────────────────────────────────────────────────────────────────────────────────────────────

export async function startEmailClaim(env: Env, auth: AuthedUser, body: { registryId?: string; email?: string }): Promise<Response> {
  const registryId = typeof body.registryId === "string" ? body.registryId.slice(0, 120) : "";
  const email = normalizeEmail(typeof body.email === "string" ? body.email : "");
  if (!registryId) return fail(400, "bad_request", "Entreprise manquante");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) || email.length > 200) return fail(400, "bad_request", "Écris l'adresse email complète.");

  const registry = await env.DB.prepare(`SELECT id, name, email, firm_id FROM company_registry WHERE id = ?`)
    .bind(registryId)
    .first<{ id: string; name: string; email: string | null; firm_id: string | null }>();
  if (!registry) return fail(404, "not_found", "Entreprise introuvable");

  if (await env.DB.prepare(`SELECT id FROM firms WHERE claimed_by = ?`).bind(auth.userId).first()) {
    return fail(409, "already_has_page", "Tu gères déjà une Page. Pour l'instant, une personne gère une seule Page.");
  }
  if (registry.firm_id && (await env.DB.prepare(`SELECT 1 FROM firms WHERE id = ? AND claimed_by IS NOT NULL`).bind(registry.firm_id).first())) {
    return fail(409, "already_managed", "Cette Page est déjà gérée. Si c'est une erreur, utilise « Signaler une erreur » sur sa fiche.");
  }

  const now = Date.now();
  const guess = await env.DB.prepare(`SELECT attempts, locked_until FROM page_claim_guesses WHERE user_id = ? AND target_id = ?`)
    .bind(auth.userId, registryId)
    .first<{ attempts: number; locked_until: string | null }>();
  if (guess?.locked_until && Date.parse(guess.locked_until) > now) {
    return fail(429, "locked", "Trop d'essais pour cette entreprise. Réessaie dans 24 h, ou envoie ton document RCCM.", { locked: true });
  }
  const failedToday = await env.DB.prepare(`SELECT COALESCE(SUM(attempts), 0) AS n FROM page_claim_guesses WHERE user_id = ? AND updated_at >= datetime('now', '-1 day')`)
    .bind(auth.userId)
    .first<{ n: number }>();
  if ((failedToday?.n ?? 0) >= MAX_FAILED_PER_DAY) return fail(429, "locked", "Trop d'essais aujourd'hui. Réessaie demain, ou envoie ton document RCCM.", { locked: true });

  if (!registry.email) {
    return fail(409, "no_email", "Aucun email n'est enregistré chez Telemo pour cette entreprise. Envoie ton document RCCM pour la faire vérifier.");
  }

  if (normalizeEmail(registry.email) !== email) {
    const attempts = (guess?.attempts ?? 0) + 1;
    const locked = attempts >= MAX_GUESSES;
    await env.DB.prepare(
      `INSERT INTO page_claim_guesses (user_id, target_id, attempts, locked_until, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, target_id) DO UPDATE SET attempts = excluded.attempts, locked_until = excluded.locked_until, updated_at = datetime('now')`
    )
      .bind(auth.userId, registryId, attempts, locked ? new Date(now + GUESS_LOCK_MS).toISOString() : null)
      .run();
    return fail(
      403,
      "email_mismatch",
      locked ? "Cette adresse ne correspond pas. Trop d'essais : réessaie dans 24 h, ou envoie ton document RCCM." : "Cette adresse ne correspond pas à celle enregistrée chez Telemo.",
      { remaining: Math.max(0, MAX_GUESSES - attempts), locked }
    );
  }

  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM page_claims WHERE user_id = ? AND target_registry_id = ? AND method = 'telemo' AND created_at >= datetime('now', '-1 hour')`
  )
    .bind(auth.userId, registryId)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_CODES_PER_HOUR) return fail(429, "too_many_codes", "Plusieurs codes ont déjà été envoyés. Réessaie dans une heure.");

  const claimId = crypto.randomUUID();
  const code = generateCode();
  await env.DB.batch([
    env.DB.prepare(`UPDATE page_claims SET status = 'replaced' WHERE user_id = ? AND target_registry_id = ? AND method = 'telemo' AND status = 'code_sent'`).bind(auth.userId, registryId),
    env.DB.prepare(
      `INSERT INTO page_claims (id, user_id, method, status, target_registry_id, company_name, code_hash, code_expires_at) VALUES (?, ?, 'telemo', 'code_sent', ?, ?, ?, ?)`
    ).bind(claimId, auth.userId, registryId, registry.name, await sha256(`${claimId}:${code}`), new Date(now + CODE_TTL_MS).toISOString()),
  ]);

  const sent = await env.NOTIFICATION.fetch("https://internal/send-page-claim-code", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.PAGE_CLAIM_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: registry.email.trim(), code, companyName: registry.name }),
  }).catch(() => null);
  if (!sent?.ok) {
    await env.DB.prepare(`UPDATE page_claims SET status = 'replaced' WHERE id = ?`).bind(claimId).run();
    return fail(502, "send_failed", "Impossible d'envoyer le code pour le moment. Réessaie dans un instant.");
  }

  return Response.json({ ok: true, claimId, maskedEmail: maskEmail(registry.email.trim().toLowerCase()), expiresInSeconds: CODE_TTL_MS / 1000 });
}

export async function verifyEmailClaim(env: Env, auth: AuthedUser, body: { claimId?: string; code?: string }): Promise<Response> {
  const code = (body.code ?? "").trim();
  if (typeof body.claimId !== "string" || !/^\d{6}$/.test(code)) return fail(400, "bad_request", "Écris le code à 6 chiffres.");

  const claim = await env.DB.prepare(
    `SELECT id, status, target_registry_id, company_name, code_hash, code_expires_at, code_attempts FROM page_claims WHERE id = ? AND user_id = ? AND method = 'telemo'`
  )
    .bind(body.claimId, auth.userId)
    .first<{ id: string; status: string; target_registry_id: string; company_name: string; code_hash: string; code_expires_at: string; code_attempts: number }>();
  const invalid = () => fail(401, "invalid_code", "Code invalide ou expiré. Demande un nouveau code.");
  if (!claim || claim.status !== "code_sent" || Date.parse(claim.code_expires_at) < Date.now() || claim.code_attempts >= MAX_CODE_ATTEMPTS) return invalid();

  if ((await sha256(`${claim.id}:${code}`)) !== claim.code_hash) {
    await env.DB.prepare(`UPDATE page_claims SET code_attempts = code_attempts + 1 WHERE id = ?`).bind(claim.id).run();
    return invalid();
  }

  try {
    // Le code est brûlé avant la publication : un double clic ne publie pas deux fois.
    const burned = await env.DB.prepare(`UPDATE page_claims SET status = 'verified', code_hash = NULL, decided_at = datetime('now') WHERE id = ? AND status = 'code_sent'`).bind(claim.id).run();
    if (!burned.meta.changes) return invalid();
    const page = await publishPage(env, auth.userId, { registryId: claim.target_registry_id, firmId: null }, null, claim.company_name);
    await env.DB.batch([
      env.DB.prepare(`UPDATE page_claims SET firm_id = ? WHERE id = ?`).bind(page.firmId, claim.id),
      env.DB.prepare(`DELETE FROM page_claim_guesses WHERE user_id = ? AND target_id = ?`).bind(auth.userId, claim.target_registry_id),
    ]);
    return Response.json({ ok: true, page: { slug: page.slug, name: claim.company_name } });
  } catch (err) {
    await env.DB.prepare(`UPDATE page_claims SET status = 'replaced' WHERE id = ?`).bind(claim.id).run();
    return errorResponse(err);
  }
}

// ─── Voie document ────────────────────────────────────────────────────────────────────────────────────────────

// Type réel d'après les premiers octets (jamais le Content-Type annoncé). Pas de SVG (peut contenir du script).
function detectDocument(bytes: Uint8Array): { ext: string; type: string } | null {
  const at = (i: number, ...b: number[]) => b.every((v, k) => bytes[i + k] === v);
  if (bytes.length > 8 && at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: "pdf", type: "application/pdf" };
  if (bytes.length > 12 && at(0, 0x89, 0x50, 0x4e, 0x47)) return { ext: "png", type: "image/png" };
  if (bytes.length > 3 && at(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (bytes.length > 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", type: "image/webp" };
  return null;
}

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t.length > 0 && t.length <= max ? t : null;
};

export async function submitDocumentClaim(env: Env, auth: AuthedUser, request: Request): Promise<Response> {
  if (Number(request.headers.get("Content-Length") ?? "0") > MAX_DOC_BYTES + 64 * 1024) return fail(413, "too_large", "Document trop lourd (5 Mo maximum).");
  const form = await request.formData().catch(() => null);
  const entry = form?.get("file") as unknown;
  const payloadRaw = form?.get("payload") as unknown;
  const file = entry as { size: number; arrayBuffer(): Promise<ArrayBuffer> } | null;
  if (!form || !file || typeof entry !== "object" || typeof file.arrayBuffer !== "function" || typeof payloadRaw !== "string") {
    return fail(400, "bad_request", "Document et informations requis.");
  }
  if (file.size === 0) return fail(400, "bad_request", "Document vide.");
  if (file.size > MAX_DOC_BYTES) return fail(413, "too_large", "Document trop lourd (5 Mo maximum).");

  let payload: { firmId?: unknown; declared?: Record<string, unknown> };
  try {
    payload = JSON.parse(payloadRaw);
  } catch {
    return fail(400, "bad_request", "Informations illisibles.");
  }
  const d = payload.declared ?? {};
  const name = clean(d.name, 120);
  const regNumber = clean(d.regNumber, 40);
  if (!name) return fail(400, "bad_request", "Le nom de l'entreprise est requis.");
  if (!regNumber || regNumber.length < 6 || !/\d/.test(regNumber)) return fail(400, "bad_request", "Le numéro RCCM est requis.");
  const declared: Declared = { name, regNumber, nif: clean(d.nif, 24), orgType: clean(d.orgType, 20), website: clean(d.website, 200), city: clean(d.city, 60) };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectDocument(bytes);
  if (!kind) return fail(400, "bad_format", "Format non pris en charge : envoie un PDF, ou une photo JPEG, PNG ou WebP.");

  if (await env.DB.prepare(`SELECT id FROM firms WHERE claimed_by = ?`).bind(auth.userId).first()) {
    return fail(409, "already_has_page", "Tu gères déjà une Page. Pour l'instant, une personne gère une seule Page.");
  }
  if (await env.DB.prepare(`SELECT id FROM page_claims WHERE user_id = ? AND status = 'pending_review'`).bind(auth.userId).first()) {
    return fail(409, "pending", "Une demande est déjà en cours d'examen.");
  }
  const today = await env.DB.prepare(`SELECT COUNT(*) AS n FROM page_claims WHERE user_id = ? AND method = 'document' AND created_at >= datetime('now', '-1 day')`).bind(auth.userId).first<{ n: number }>();
  if ((today?.n ?? 0) >= MAX_DOCUMENTS_PER_DAY) return fail(429, "too_many", "Trop de demandes aujourd'hui. Réessaie demain.");

  let firmId: string | null = null;
  if (typeof payload.firmId === "string" && payload.firmId) {
    const firm = await env.DB.prepare(`SELECT id, kind, claimed_by, profile_public FROM firms WHERE id = ?`).bind(payload.firmId.slice(0, 120)).first<{ id: string; kind: string; claimed_by: string | null; profile_public: number }>();
    if (!firm || !firm.profile_public) return fail(404, "not_found", "Fiche introuvable");
    if (firm.kind === "personne") return fail(409, "not_claimable", "Cette fiche ne peut pas être réclamée.");
    if (firm.claimed_by) return fail(409, "already_managed", "Cette Page est déjà gérée par quelqu'un d'autre.");
    firmId = firm.id;
  }

  const claimId = crypto.randomUUID();
  const key = `claims/${claimId}/${randomHex()}.${kind.ext}`;
  await env.PDFS.put(key, bytes, { httpMetadata: { contentType: kind.type } });
  await env.DB.prepare(
    `INSERT INTO page_claims (id, user_id, method, status, target_firm_id, company_name, declared, document_key, document_type) VALUES (?, ?, 'document', 'pending_review', ?, ?, ?, ?, ?)`
  )
    .bind(claimId, auth.userId, firmId, name, JSON.stringify(declared), key, kind.type)
    .run();

  return Response.json({ ok: true, claimId, status: "pending_review" });
}

// ─── État de la personne connectée ────────────────────────────────────────────────────────────────────────────

export async function getMyPage(env: Env, auth: AuthedUser): Promise<Response> {
  const [page, claim] = await Promise.all([
    env.DB.prepare(`SELECT id, slug, name, kind, verified, managed_by FROM firms WHERE claimed_by = ?`).bind(auth.userId).first(),
    env.DB.prepare(`SELECT id, method, status, company_name, note, created_at, decided_at FROM page_claims WHERE user_id = ? AND status <> 'replaced' ORDER BY created_at DESC LIMIT 1`).bind(auth.userId).first(),
  ]);
  return Response.json({ ok: true, page: page ?? null, claim: claim ?? null });
}

// ─── Admin (protégé en amont par api-gateway : requireAdmin) ──────────────────────────────────────────────────

export async function listClaims(env: Env, url: URL): Promise<Response> {
  const status = url.searchParams.get("status") ?? "pending_review";
  const rows = status === "all"
    ? await env.DB.prepare(`SELECT id, user_id, method, status, company_name, declared, target_firm_id, document_type, note, created_at, decided_at FROM page_claims WHERE method = 'document' ORDER BY created_at DESC LIMIT 100`).all<{ declared: string | null } & Record<string, unknown>>()
    : await env.DB.prepare(`SELECT id, user_id, method, status, company_name, declared, target_firm_id, document_type, note, created_at, decided_at FROM page_claims WHERE method = 'document' AND status = ? ORDER BY created_at DESC LIMIT 100`).bind(status).all<{ declared: string | null } & Record<string, unknown>>();
  return Response.json({
    ok: true,
    claims: rows.results.map((r) => ({ ...r, declared: r.declared ? (JSON.parse(r.declared) as Declared) : null })),
  });
}

export async function getClaimDocument(env: Env, id: string): Promise<Response> {
  const claim = await env.DB.prepare(`SELECT document_key, document_type FROM page_claims WHERE id = ?`).bind(id).first<{ document_key: string | null; document_type: string | null }>();
  if (!claim?.document_key) return new Response("Introuvable", { status: 404 });
  const object = await env.PDFS.get(claim.document_key);
  if (!object) return new Response("Introuvable", { status: 404 });
  return new Response(object.body, {
    headers: { "Content-Type": claim.document_type ?? "application/octet-stream", "Content-Disposition": "inline", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function decideClaim(env: Env, id: string, body: { approve?: boolean; note?: string }): Promise<Response> {
  const claim = await env.DB.prepare(`SELECT id, user_id, status, company_name, declared, target_firm_id FROM page_claims WHERE id = ? AND method = 'document'`)
    .bind(id)
    .first<{ id: string; user_id: string; status: string; company_name: string; declared: string | null; target_firm_id: string | null }>();
  if (!claim) return fail(404, "not_found", "Demande introuvable");
  if (claim.status !== "pending_review") return fail(409, "already_decided", "Cette demande a déjà été traitée.");

  if (body.approve !== true) {
    const note = clean(body.note, 300);
    if (!note || note.length < 3) return fail(400, "bad_request", "Écris le motif du refus (il sera montré à la personne).");
    await env.DB.prepare(`UPDATE page_claims SET status = 'rejected', note = ?, decided_at = datetime('now') WHERE id = ?`).bind(note, id).run();
    return Response.json({ ok: true, status: "rejected" });
  }

  try {
    const declared = claim.declared ? (JSON.parse(claim.declared) as Declared) : null;
    const page = await publishPage(env, claim.user_id, { registryId: null, firmId: claim.target_firm_id }, declared, claim.company_name);
    await env.DB.prepare(`UPDATE page_claims SET status = 'verified', note = NULL, firm_id = ?, decided_at = datetime('now') WHERE id = ?`).bind(page.firmId, id).run();
    return Response.json({ ok: true, status: "verified", slug: page.slug });
  } catch (err) {
    return errorResponse(err);
  }
}
