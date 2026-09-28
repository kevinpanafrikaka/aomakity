import type { Env, ParserQueueMessage } from "./types";
import type { FetchedPage } from "./crawler";

async function hashString(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

// Stocke la page brute dans R2 (bucket makony-raw) puis notifie extractor via
// parser-queue — on ne pousse que la référence (clé R2 + URL), pas le HTML complet,
// pour garder les messages de queue légers.
export async function enqueueRawPage(
  env: Env,
  sourceId: string,
  sourceName: string,
  page: FetchedPage
): Promise<void> {
  const hash = await hashString(page.url + page.html.length);
  const day = new Date().toISOString().slice(0, 10);
  const r2Key = `raw/${sourceId}/${day}/${hash}.html`;

  await env.RAW.put(r2Key, page.html, {
    httpMetadata: { contentType: "text/html; charset=utf-8" },
  });

  const message: ParserQueueMessage = {
    sourceId,
    sourceName,
    url: page.url,
    r2Key,
  };
  await env.PARSER_QUEUE.send(message);
}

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
