import type { Env } from "./types";

// Réglages du site public (pied de page : réseaux sociaux, contact, présentation), modifiables dans l'admin
// (onglet « Site public », 25/12/2026). Lecture publique (GET /site-settings), écriture par l'admin seulement
// (PUT /admin/site-settings ; api-gateway vérifie l'admin en amont, comme pour /admin/users).
// Une valeur vide efface le réglage : le site masque alors l'élément correspondant.

const URL_KEYS = ["facebook", "linkedin", "instagram", "tiktok"] as const;
const TEXT_LIMITS: Record<string, number> = { contact_email: 120, contact_phone: 30, contact_city: 60, footer_text: 400 };
export const SETTING_KEYS = [...URL_KEYS, ...Object.keys(TEXT_LIMITS)];

type Settings = Record<string, string>;

async function readAll(env: Env): Promise<Settings> {
  try {
    const rows = await env.DB.prepare("SELECT key, value FROM site_settings").all<{ key: string; value: string }>();
    const out: Settings = {};
    for (const row of rows.results ?? []) if (SETTING_KEYS.includes(row.key)) out[row.key] = row.value;
    return out;
  } catch {
    // Table absente (migration 089 pas encore appliquée) : site sans réglages plutôt qu'une erreur.
    return {};
  }
}

export async function getSiteSettings(env: Env): Promise<Response> {
  return Response.json({ ok: true, data: await readAll(env) }, { headers: { "Cache-Control": "public, max-age=300" } });
}

function validate(key: string, raw: unknown): string | { error: string } {
  if (typeof raw !== "string") return { error: `${key} : texte attendu` };
  const value = raw.trim();
  if (value === "") return "";
  if ((URL_KEYS as readonly string[]).includes(key)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return { error: `${key} : adresse invalide` };
    }
    if (url.protocol !== "https:") return { error: `${key} : l'adresse doit commencer par https://` };
    if (value.length > 300) return { error: `${key} : adresse trop longue` };
    return url.toString();
  }
  const limit = TEXT_LIMITS[key] ?? 0;
  if (value.length > limit) return { error: `${key} : ${limit} caractères au plus` };
  if (key === "contact_email" && !/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(value)) return { error: "Email de contact invalide" };
  if (key === "contact_phone" && !/^\+?[0-9 ().-]{6,30}$/.test(value)) return { error: "Téléphone de contact invalide" };
  return value;
}

export async function updateSiteSettings(request: Request, env: Env): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: { code: "bad_request", message: "JSON invalide" } }, { status: 400 });
  }
  const statements: D1PreparedStatement[] = [];
  for (const key of SETTING_KEYS) {
    if (!(key in body)) continue;
    const result = validate(key, body[key]);
    if (typeof result !== "string") return Response.json({ ok: false, error: { code: "invalid", message: result.error } }, { status: 400 });
    statements.push(
      result === ""
        ? env.DB.prepare("DELETE FROM site_settings WHERE key = ?").bind(key)
        : env.DB.prepare(
            "INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
          ).bind(key, result),
    );
  }
  if (statements.length > 0) await env.DB.batch(statements);
  return Response.json({ ok: true, data: await readAll(env) });
}
