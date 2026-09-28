import type { Env } from "./types";
import { enrichTender } from "./enrich";

// TEMPORAIRE — à retirer après usage (voir "Notes de test" du CLAUDE.md).
// Relance l'enrichissement des AO à reprendre : jamais enrichis (messages abandonnés par la
// file), résumé vide/cassé (JSON brut, texte à trous), ou région/secteur manquants.
// Un seul AO par appel : la limite de 50 sous-requêtes/invocation ne permet pas d'en traiter
// plusieurs (PDF R2 + ai-gateway + OCR_QUEUE + D1 par AO).
//   GET  /_debug_retry?before=YYYY-MM-DD%20HH:MM:SS   -> liste les AO éligibles (aucune écriture)
//   POST /_debug_retry?before=YYYY-MM-DD%20HH:MM:SS   -> traite le premier AO éligible
// `before` (UTC) est un repère fixe pour toute la campagne : un AO déjà repris (updated_at >=
// before) n'est plus éligible, même si sa région reste légitimement vide ensuite.
// Authentification : Authorization: Bearer <DEBUG_SECRET> — secret dédié à cette route (posé
// avec `wrangler secret put DEBUG_SECRET`, à supprimer avec elle), pour ne pas dépendre de
// INTERNAL_SECRET (chiffré, illisible) ni le faire tourner sur tous les workers.

// SQL d'éligibilité. Les AO sans PDF (texte/images déjà OCRisés à l'extraction) sont exclus :
// il n'y a rien à re-lire pour eux.
const ELIGIBLE_SQL = `
  SELECT id, pdf_url FROM tenders
  WHERE pdf_url IS NOT NULL
    AND updated_at < ?
    AND (
      enriched = 0
      OR summary IS NULL OR summary = '' OR length(summary) < 40
      OR summary LIKE '%{%' OR summary LIKE '%"summary"%' OR summary LIKE 'Voici%'
      OR summary GLOB '*[[][^0-9]*]*'
      OR region IS NULL OR sector IS NULL
    )
  ORDER BY created_at`;

export async function handleDebugRetry(request: Request, env: Env): Promise<Response> {
  if (!env.DEBUG_SECRET || request.headers.get("Authorization") !== `Bearer ${env.DEBUG_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const before = new URL(request.url).searchParams.get("before") ?? "";
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(before)) {
    return Response.json({ error: "paramètre before requis, format 'YYYY-MM-DD HH:MM:SS' (UTC)" }, { status: 400 });
  }

  const { results } = await env.DB.prepare(ELIGIBLE_SQL).bind(before).all<{ id: string; pdf_url: string }>();

  if (request.method !== "POST") {
    return Response.json({ eligible: results.length, ids: results.map((r) => r.id) });
  }

  const next = results[0];
  if (!next) return Response.json({ done: true, remaining: 0 });

  try {
    await enrichTender(env, { tenderId: next.id, pdfKey: next.pdf_url });
  } catch (err) {
    // En cas d'échec (quota IA épuisé...) l'AO reste éligible : on peut simplement relancer.
    return Response.json({ failed: next.id, error: String(err), remaining: results.length }, { status: 502 });
  }

  // enrichTender met à jour updated_at quand il termine. Sinon (PDF scanné), il a seulement
  // posté le message sur ocr-queue : on pose le repère nous-mêmes pour ne pas renvoyer le même
  // AO à l'OCR à chaque appel — l'OCR terminera l'enrichissement de son côté.
  const after = await env.DB.prepare(`SELECT updated_at FROM tenders WHERE id = ?`).bind(next.id).first<{ updated_at: string }>();
  const finished = after !== null && after.updated_at >= before;
  if (!finished) {
    await env.DB.prepare(`UPDATE tenders SET updated_at = datetime('now') WHERE id = ?`).bind(next.id).run();
  }

  return Response.json({ processed: next.id, ocr_queued: !finished, remaining: results.length - 1 });
}
