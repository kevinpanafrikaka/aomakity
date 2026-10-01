import type { Env } from "./types";

// AO similaires (01/10/2026) : comparaison par le sens (vecteurs MiniLM de tender_embeddings, produit scalaire = cosinus) entre l'AO demandé
// et les AO visibles (actifs, ni clôturés ni sans date depuis plus de 90 jours, mêmes règles que le fil). Environ 340 vecteurs : quelques millisecondes.
const MIN_SCORE = 0.6; // en dessous, les AO n'ont presque rien en commun : mieux vaut n'en montrer aucun
const LIMIT = 3;

function decode(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

export async function getSimilar(env: Env, id: string): Promise<Response> {
  const own = await env.DB.prepare(`SELECT vector FROM tender_embeddings WHERE tender_id = ?`).bind(id).first<{ vector: string }>();
  if (!own) return Response.json({ ok: true, similar: [] }, { headers: { "Cache-Control": "public, max-age=300" } });
  const base = decode(own.vector);

  const { results } = await env.DB.prepare(
    `SELECT e.tender_id AS id, e.vector FROM tender_embeddings e JOIN tenders t ON t.id = e.tender_id
     WHERE t.status = 'active' AND t.id != ?
       AND ((t.deadline_at IS NULL AND (t.published_at IS NULL OR date(t.published_at) >= date('now', '-90 days'))) OR date(t.deadline_at) >= date('now'))`
  )
    .bind(id)
    .all<{ id: string; vector: string }>();

  const scored = results
    .map((row) => {
      const other = decode(row.vector);
      let dot = 0;
      for (let i = 0; i < base.length; i++) dot += (base[i] as number) * (other[i] as number);
      return { id: row.id, score: Math.round(dot * 1000) / 1000 };
    })
    .filter((item) => item.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, LIMIT);

  return Response.json({ ok: true, similar: scored }, { headers: { "Cache-Control": "public, max-age=300" } });
}
