import type { Env, ParserQueueMessage } from "./types";

// Pour les sources qui listent des items individuels identifiables (ex: fichiers d'une
// API JSON) plutôt qu'une page HTML à découper. itemId doit être stable et propre à la
// source (ex: l'ID numérique du fichier côté ARMP) — il sert de clé de déduplication.
export async function enqueueRawItem(
  env: Env,
  sourceId: string,
  sourceName: string,
  itemId: string,
  extension: string,
  content: string,
  contentType: string,
  itemUrl: string
): Promise<void> {
  const r2Key = `raw/${sourceId}/${itemId}.${extension}`;

  await env.RAW.put(r2Key, content, {
    httpMetadata: { contentType },
  });

  await env.DB.prepare(
    "INSERT INTO raw_pages (id, source_id, url, r2_key, status) VALUES (?, ?, ?, ?, 'pending')"
  )
    .bind(`${sourceId}_${itemId}`, sourceId, itemUrl, r2Key)
    .run();

  const message: ParserQueueMessage = { sourceId, sourceName, url: itemUrl, r2Key };
  await env.PARSER_QUEUE.send(message);
}

// La liste des sources JSON-listées est triée du plus récent au plus ancien : dès qu'un
// item est déjà connu, tout ce qui suit l'est aussi — cette vérification sert de
// condition d'arrêt à la pagination (voir sources/armp.ts).
export async function isAlreadyCollected(env: Env, sourceId: string, itemId: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 FROM raw_pages WHERE id = ?")
    .bind(`${sourceId}_${itemId}`)
    .first();
  return row !== null;
}
