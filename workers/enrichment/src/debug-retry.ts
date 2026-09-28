import type { Env } from "./types";
import { enrichTender } from "./enrich";

// TEMPORAIRE — à retirer après usage (voir "Notes de test" du CLAUDE.md).
// Relance l'enrichissement des AO restés bloqués (messages abandonnés par la file après
// épuisement des tentatives). Un seul AO par appel : la limite de 50 sous-requêtes/invocation
// ne permet pas d'en traiter plusieurs (PDF R2 + ai-gateway + OCR_QUEUE + D1 par AO).
//   GET  /_debug_retry            -> liste les AO éligibles (aucune écriture)
//   POST /_debug_retry            -> traite le premier AO éligible
// Authentification : Authorization: Bearer <INTERNAL_SECRET>
export async function handleDebugRetry(request: Request, env: Env): Promise<Response> {
  if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { results } = await env.DB.prepare(
    `SELECT id, pdf_url FROM tenders
     WHERE pdf_url IS NOT NULL AND (enriched = 0 OR summary IS NULL OR summary = '')
     ORDER BY created_at`
  ).all<{ id: string; pdf_url: string }>();

  if (request.method !== "POST") {
    return Response.json({ eligible: results.length, ids: results.map((r) => r.id) });
  }

  const next = results[0];
  if (!next) return Response.json({ done: true, remaining: 0 });

  try {
    await enrichTender(env, { tenderId: next.id, pdfKey: next.pdf_url });
    return Response.json({ processed: next.id, remaining: results.length - 1 });
  } catch (err) {
    return Response.json({ failed: next.id, error: String(err), remaining: results.length }, { status: 502 });
  }
}
