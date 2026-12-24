import type { Env } from "./types";

// Doublons (01/10/2026, décision de Kevin) : un même avis publié par deux sources (O'boulot reprend JAO Guinée et 224 Business) ou deux fois par la
// même. Règle « le premier arrivé gagne » : l'AO arrivé après est masqué (status = 'duplicate', duplicate_of = carte conservée, réversible) et la
// carte conservée reçoit ce qui lui manque (date limite, PDF). Règle de ressemblance STRICTE (les 15 paires qu'une règle à 60 % aurait fusionnées à tort
// avaient des dates limites différentes) : mêmes mots distinctifs à 85 % au moins, 3 mots au moins, dates limites à 3 jours près quand les deux sont connues.
// Les avis de la Banque mondiale ne sont jamais comparés entre eux (deux postes au titre identique sont deux annonces, de projets différents).

const GENERIC = new Set(
  ("avis manifestation manifestations interet interets services service consultant consultants consultante recrutement appel appels offre offres pour dans cadre projet selection individuel individuelle individuels individus individu marche etude cabinet cabinets bureau relatif relative sans dune dun " +
    "achat public publique annonce approvisionnement acquisition fourniture livraison prestation prestations demande prix dossier termes reference publication sollicitation").split(" ")
);

const strip = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function distinctWords(title: string): Set<string> {
  return new Set((strip(title).match(/[a-z0-9]{4,}/g) ?? []).filter((w) => !GENERIC.has(w)));
}

export interface DedupeRow {
  id: string;
  source: string;
  title: string;
  deadline_at: string | null;
}

const day = (value: string | null): number | null => (value ? Date.parse(value.slice(0, 10)) : null);

export function sameTender(a: DedupeRow, b: DedupeRow): boolean {
  if (a.source === "src_worldbank" && b.source === "src_worldbank") return false;
  const wa = distinctWords(a.title);
  const wb = distinctWords(b.title);
  if (wa.size < 3 || wb.size < 3) return false;
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  if (common / (wa.size + wb.size - common) < 0.85) return false;
  const da = day(a.deadline_at);
  const db = day(b.deadline_at);
  if (da !== null && db !== null && Math.abs(da - db) > 3 * 86_400_000) return false;
  return true;
}

// Appelé par enrich.ts une fois la date limite connue, avant l'alerte : si un AO plus ancien (ou arrivé avant) est le même avis, celui-ci est masqué.
export async function markIfDuplicate(env: Env, tenderId: string): Promise<boolean> {
  const me = await env.DB.prepare(`SELECT id, source, title, deadline_at, created_at, pdf_url FROM tenders WHERE id = ?`)
    .bind(tenderId)
    .first<DedupeRow & { created_at: string; pdf_url: string | null }>();
  if (!me) return false;
  // Un avis publié sur AOMakity par son émetteur n'est jamais masqué : c'est la version d'origine (24/12/2026).
  // Les copies collectées ensuite ailleurs le reconnaissent comme carte conservée et sont masquées à sa place.
  if (me.source === "src_aomakity") return false;
  const { results } = await env.DB.prepare(
    `SELECT id, source, title, deadline_at, pdf_url FROM tenders
     WHERE status = 'active' AND notice_type = 'opportunity' AND id != ? AND created_at >= datetime('now', '-150 days')
       AND (created_at < ? OR (created_at = ? AND id < ?)) ORDER BY created_at ASC`
  )
    .bind(me.id, me.created_at, me.created_at, me.id)
    .all<DedupeRow & { pdf_url: string | null }>();
  const kept = results.find((row) => sameTender(me, row));
  if (!kept) return false;

  await env.DB.prepare(`UPDATE tenders SET status = 'duplicate', duplicate_of = ?, updated_at = datetime('now') WHERE id = ?`).bind(kept.id, me.id).run();
  // La carte conservée récupère ce qu'elle n'a pas.
  if (!kept.deadline_at && me.deadline_at) await env.DB.prepare(`UPDATE tenders SET deadline_at = ? WHERE id = ? AND deadline_at IS NULL`).bind(me.deadline_at, kept.id).run();
  if (!kept.pdf_url && me.pdf_url) await env.DB.prepare(`UPDATE tenders SET pdf_url = ? WHERE id = ? AND pdf_url IS NULL`).bind(me.pdf_url, kept.id).run();
  console.log(JSON.stringify({ level: "log", worker: "enrichment", tenderId, message: `doublon de ${kept.id}, masqué` }));
  return true;
}
