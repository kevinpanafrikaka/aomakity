import type { Env, Source } from "./types";

// Palette des fiches par défaut : quelques teintes sobres, lisibles avec du texte blanc.
const PALETTE = ["#1E6091", "#9A5B13", "#6A4C93", "#C2410C", "#1F7A5A", "#8A2C5B", "#3D5A80"];

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// Règle de Kevin (29/09/2026) : chaque source de AOMakity a sa fiche dédiée. Quand une source est ajoutée (ligne dans
// `sources`) sans fiche, on lui en crée une par défaut, gérée par AOMakity (managed_by = 'makony') ; le texte de
// présentation et la couleur peuvent ensuite être affinés par migration. Ne touche jamais une fiche déjà remplie.
export async function ensureSourceProfile(env: Env, source: Source & { slug?: string | null }): Promise<void> {
  if (source.slug) return;
  const slug = source.id.replace(/^src_/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || source.id;
  const initials = source.name
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, "")[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || slug.slice(0, 2).toUpperCase();
  const color = PALETTE[hash(source.id) % PALETTE.length] ?? "#1E6091";

  await env.DB.prepare(
    `UPDATE sources SET slug = COALESCE(slug, ?), initials = COALESCE(initials, ?), accent_color = COALESCE(accent_color, ?) WHERE id = ?`
  )
    .bind(slug, initials, color, source.id)
    .run();
}
