import type { Env, OrgRow, Viewer } from "./types";

// Fiche publique de l'émetteur dans AOM World (30/12/2026, accord de Kevin) : créée au premier AO publié, pour qu'on puisse
// le « Suivre » depuis sa carte. Elle réutilise la table buyers (db-tenders) et ses suivis (buyer_follows).
// Jamais d'email, de téléphone, de RCCM ni de NIF ici : la fiche est publique.
export const pageId = (orgId: string) => `aom_${orgId}`;

function slugify(name: string): string {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
  return slug || "emetteur";
}

function logoUrl(env: Env, viewer: Viewer): string | null {
  const key = viewer.companyCard?.logoKey;
  return key ? `${env.API_URL}/api/media/${key}` : null;
}

// Renvoie l'identifiant de la fiche. Une fiche du même nom, créée par AOMakity à partir des avis collectés, n'est JAMAIS
// reprise automatiquement (le nom ne prouve rien) : seul l'administrateur peut faire ce lien (adminReviewOrg).
export async function ensurePage(env: Env, org: OrgRow, viewer: Viewer): Promise<string> {
  if (org.buyer_id) return org.buyer_id;
  const id = pageId(org.id);
  const base = slugify(org.name);
  for (let n = 1; n <= 50; n++) {
    await env.TENDERS_DB.prepare(
      `INSERT OR IGNORE INTO buyers (id, slug, name, kind, website, initials, logo_url, verified, managed_by, profile_public)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'source', 1)`
    )
      .bind(id, n === 1 ? base : `${base}-${n}`, org.name, org.kind, org.website, org.name.slice(0, 2).toUpperCase(), logoUrl(env, viewer))
      .run();
    const found = await env.TENDERS_DB.prepare(`SELECT id FROM buyers WHERE id = ?`).bind(id).first<{ id: string }>();
    if (found) {
      await env.DB.prepare(`UPDATE issuer_orgs SET buyer_id = ? WHERE id = ? AND buyer_id IS NULL`).bind(id, org.id).run();
      return id;
    }
  }
  throw new Error(`fiche émetteur : aucune adresse libre pour ${base}`);
}

// Un nouveau logo efface l'ancien fichier (worker user) : la fiche et les cartes déjà publiées doivent suivre.
export async function syncPageLogo(env: Env, org: OrgRow, viewer: Viewer): Promise<void> {
  if (org.buyer_id !== pageId(org.id)) return;
  const url = logoUrl(env, viewer);
  const changed = await env.TENDERS_DB.prepare(`UPDATE buyers SET logo_url = ? WHERE id = ? AND logo_url IS NOT ?`).bind(url, org.buyer_id, url).run();
  if (!changed.meta.changes) return;
  await env.TENDERS_DB.prepare(`UPDATE tenders SET issuer_card = json_set(issuer_card, '$.logoKey', ?) WHERE buyer_id = ? AND issuer_card IS NOT NULL`)
    .bind(viewer.companyCard?.logoKey ?? null, org.buyer_id)
    .run();
}
