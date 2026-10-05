import type { Env, ParserQueueMessage } from "./types";
import { parseArmp } from "./parse/armp";
import { parse224Business } from "./parse/224business";
import { parseJaoGuinee } from "./parse/jaoguinee";
import { parseOboulot } from "./parse/oboulot";
import { parseDgcmp, normalizeDgcmpPost, extractPlainText, type DgcmpPost } from "./parse/dgcmp";
import { storeTender, storeWithPdfBytes, hashBytes } from "./store";
import { parseJ360 } from "./parse/j360";
import { parseLeTravail224 } from "./parse/letravail224";
import { parsePubGuinee } from "./parse/pubguinee";
import { parseGuineeJobs } from "./parse/guineejobs";
import { parseEnabel } from "./parse/enabel";
import { parseTelemo } from "./parse/telemo";
import { parseEcowas } from "./parse/ecowas";
import { parseIsdb } from "./parse/isdb";
import { parseCmg } from "./parse/cmg";
import { parseOmvs } from "./parse/omvs";
import { parseEbid } from "./parse/ebid";
import { parsePress } from "./parse/press";
import { parseWorldBank } from "./parse/worldbank";

// Une source est traitée par le module de src/parse/ portant son id — même principe que
// COLLECTORS côté collector (src/index.ts).
const PARSERS: Record<string, (env: Env, message: ParserQueueMessage) => Promise<void>> = {
  src_armp: parseArmp,
  src_224business: parse224Business,
  src_jaoguinee: parseJaoGuinee,
  src_oboulot: parseOboulot,
  src_dgcmp: parseDgcmp,
  src_j360: parseJ360,
  src_letravail224: parseLeTravail224,
  src_pubguinee: parsePubGuinee,
  src_guineejobs: parseGuineeJobs,
  src_enabel: parseEnabel,
  src_telemo: parseTelemo,
  src_ecowas: parseEcowas,
  src_isdb: parseIsdb,
  src_cmg: parseCmg,
  src_omvs: parseOmvs,
  src_ebid: parseEbid,
  src_visionguinee: parsePress,
  src_guinee7: parsePress,
  src_guinee360: parsePress,
  src_lerevelateur224: parsePress,
  src_worldbank: parseWorldBank,
};

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// Relais DGCMP (04/10/2026, décision de Kevin) : un appareil sur sa connexion personnelle
// (pas un service tiers, pas un navigateur usurpé) lit l'API DGCMP et transmet ici le post
// WordPress brut, plus les octets du PDF s'il a pu les télécharger lui-même — ce worker ne
// contacte jamais dgcmp.gov.gn depuis cette route, il se contente de ranger ce qu'on lui donne,
// exactement comme le ferait le pipeline normal collector → extractor.
async function handleDgcmpRelay(request: Request, env: Env): Promise<Response> {
  if (!env.RELAY_SECRET || request.headers.get("X-Relay-Secret") !== env.RELAY_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }
  let body: { post: DgcmpPost; pdfBase64?: string };
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const post = body.post;
  if (!post || typeof post.id !== "number") {
    return new Response("Missing post", { status: 400 });
  }

  const sourceId = "src_dgcmp";
  const rawId = `${sourceId}_${post.id}`;
  const existing = await env.DB.prepare("SELECT 1 FROM raw_pages WHERE id = ?").bind(rawId).first();
  if (existing) {
    return new Response(JSON.stringify({ status: "already_known" }), { headers: { "content-type": "application/json" } });
  }

  const r2Key = `raw/${sourceId}/${post.id}.json`;
  await env.RAW.put(r2Key, JSON.stringify(post), { httpMetadata: { contentType: "application/json" } });
  await env.DB.prepare("INSERT INTO raw_pages (id, source_id, url, r2_key, status) VALUES (?, ?, ?, ?, 'pending')")
    .bind(rawId, sourceId, post.link, r2Key)
    .run();

  const { base, contentHtml, realPdfUrl, pageImages } = normalizeDgcmpPost(sourceId, post);

  try {
    if (realPdfUrl && body.pdfBase64) {
      await storeWithPdfBytes(env, base, base64ToArrayBuffer(body.pdfBase64), realPdfUrl);
    } else if (realPdfUrl) {
      // Le téléphone n'a pas pu récupérer le PDF (ex. coupure réseau) : on retente par le chemin normal.
      await storeTender(env, { ...base, document: { kind: "pdf", pdfSourceUrl: realPdfUrl } });
    } else if (pageImages.length > 0) {
      await storeTender(env, { ...base, document: { kind: "images", imageUrls: pageImages } });
    } else {
      const text = extractPlainText(contentHtml);
      if (text.length >= 100) {
        await storeTender(env, { ...base, document: { kind: "text", text } });
      }
    }
  } catch (err) {
    console.log(JSON.stringify({ level: "error", worker: "extractor", source: sourceId, message: `relais DGCMP : ${String(err)}` }));
    return new Response(JSON.stringify({ status: "error", message: String(err) }), { status: 500, headers: { "content-type": "application/json" } });
  }

  return new Response(JSON.stringify({ status: "stored" }), { headers: { "content-type": "application/json" } });
}

// Rattrapage DGCMP (04/10/2026) : avant le relais, de nombreux "PDF" stockés par ScraperAPI/Scrape.do
// étaient en réalité des pages de blocage (texte illisible, aucune date limite). Le téléphone de Kevin
// relit ces avis déjà en base (liste donnée par cette route) et renvoie le vrai PDF à /_relay/dgcmp-backfill.
// 06/10/2026 : élargie aux avis écartés (attribution/plan/rectificatif, status='excluded') — avant, seules les
// opportunités actives étaient couvertes, donc les avis d'attribution DGCMP gardaient leur fausse page de
// blocage (confirmé : un "PDF" de 674 octets, en réalité une page HTML sgcaptcha) et le rattrapage
// d'extraction des gagnants ne pouvait rien lire.
async function handleDgcmpBackfillList(request: Request, env: Env): Promise<Response> {
  if (!env.RELAY_SECRET || request.headers.get("X-Relay-Secret") !== env.RELAY_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }
  const url = new URL(request.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "30") || 30, 100);
  const rows = await env.DB.prepare(
    `SELECT id, source_url FROM tenders
     WHERE source = 'src_dgcmp'
       AND (source_text IS NULL OR length(source_text) < 50)
       AND (
         (status = 'active' AND deadline_at IS NULL)
         OR (status = 'excluded' AND notice_type IN ('attribution', 'plan', 'rectificatif'))
       )
     ORDER BY published_at DESC
     LIMIT ?`
  )
    .bind(limit)
    .all();
  return new Response(JSON.stringify({ items: rows.results }), { headers: { "content-type": "application/json" } });
}

async function handleDgcmpBackfill(request: Request, env: Env): Promise<Response> {
  if (!env.RELAY_SECRET || request.headers.get("X-Relay-Secret") !== env.RELAY_SECRET) {
    return new Response("Unauthorized", { status: 401 });
  }
  let body: { tenderId?: string; pdfBase64?: string };
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const tenderId = body.tenderId;
  if (!tenderId || !tenderId.startsWith("src_dgcmp_") || !body.pdfBase64) {
    return new Response("Missing tenderId or pdfBase64", { status: 400 });
  }

  const existing = await env.DB.prepare("SELECT id, notice_type FROM tenders WHERE id = ? AND source = 'src_dgcmp'")
    .bind(tenderId)
    .first<{ id: string; notice_type: string | null }>();
  if (!existing) {
    return new Response(JSON.stringify({ status: "unknown_tender" }), { status: 404, headers: { "content-type": "application/json" } });
  }
  // Avis déjà classé attribution/plan/rectificatif (06/10/2026) : noticeOnly plutôt que le chemin normal, qui
  // dépend d'une reconnaissance du type à partir du texte (pouvait échouer sur une formulation inhabituelle).
  const isNotice = existing.notice_type === "attribution" || existing.notice_type === "plan" || existing.notice_type === "rectificatif";

  const pdfBytes = base64ToArrayBuffer(body.pdfBase64);
  const magic = String.fromCharCode(...new Uint8Array(pdfBytes.slice(0, 5)));
  if (magic !== "%PDF-") {
    return new Response(JSON.stringify({ status: "not_a_pdf" }), { status: 400, headers: { "content-type": "application/json" } });
  }

  const pdfHash = await hashBytes(pdfBytes);
  const pdfKey = `pdfs/src_dgcmp/${tenderId}.pdf`;
  await env.PDFS.put(pdfKey, pdfBytes, { httpMetadata: { contentType: "application/pdf" } });
  await env.DB.prepare("UPDATE tenders SET pdf_url = ?, pdf_hash = ? WHERE id = ?").bind(pdfKey, pdfHash, tenderId).run();
  // Rattrapage complet, pas seulement la date (05/10/2026, bug trouvé en audit) : deadlineOnly ne touchait jamais
  // le résumé, laissant 120 avis DGCMP avec un vrai texte relu mais aucun résumé — le message normal fait tout
  // (texte, type d'avis, résumé, secteur, date sans écraser une date déjà posée) grâce à enrichTender/enrich.ts.
  await env.ENRICHMENT_QUEUE.send(isNotice ? { tenderId, pdfKey, noticeOnly: true } : { tenderId, pdfKey });

  return new Response(JSON.stringify({ status: "updated" }), { headers: { "content-type": "application/json" } });
}

export default {
  // Les routes de rattrapage (_debug_backfill) ont été retirées le 30/09/2026 une fois les rattrapages terminés ; les fonctions
  // restent dans backfill.ts si un nouveau rattrapage est nécessaire (à rebrancher temporairement, puis retirer).
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/_relay/dgcmp" && request.method === "POST") {
      return handleDgcmpRelay(request, env);
    }
    if (url.pathname === "/_relay/dgcmp-backfill-list" && request.method === "GET") {
      return handleDgcmpBackfillList(request, env);
    }
    if (url.pathname === "/_relay/dgcmp-backfill" && request.method === "POST") {
      return handleDgcmpBackfill(request, env);
    }
    return new Response("Not found", { status: 404 });
  },

  async queue(batch: MessageBatch<ParserQueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const parse = PARSERS[message.body.sourceId];
      if (!parse) {
        message.ack(); // pas de parseur pour cette source, rien à faire
        continue;
      }

      try {
        await parse(env, message.body);
        message.ack();
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "error",
            worker: "extractor",
            source: message.body.sourceId,
            r2Key: message.body.r2Key,
            message: String(err),
          })
        );
        message.retry();
      }
    }
  },
};
