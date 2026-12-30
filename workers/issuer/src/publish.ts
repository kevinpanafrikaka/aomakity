import type { Env, IssuerTenderRow } from "./types";
import { parseCriteria, parseList } from "./tenders";

const SOURCE = "src_aomakity";

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function formatDeadline(deadline: string): string {
  const [y, m, d] = deadline.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

// Faits fournis par l'émetteur lui-même : placés avant le texte du document pour le résumé IA (enrichment/official-facts.ts).
function officialFacts(t: IssuerTenderRow, orgName: string): string {
  const lines = [`Émetteur : ${orgName} (publié directement sur AOMakity)`];
  if (t.reference) lines.push(`Référence : ${t.reference}`);
  if (t.deadline_at) lines.push(`Date limite de dépôt des offres : ${formatDeadline(t.deadline_at)}`);
  if (t.submission) lines.push(`Mode de dépôt : ${t.submission}`);
  if (t.contact_email) lines.push(`Contact : ${t.contact_email}`);
  if (t.doc_key && t.description) lines.push(`Présentation par l'émetteur : ${t.description.slice(0, 2000)}`);
  return lines.join("\n");
}

// Inscrit l'AO publié dans le fil (db-tenders), comme un avis collecté : même chaîne de résumé, de classement et d'alertes
// (enrichment-queue). La région, le secteur et le type choisis par l'émetteur priment sur ceux de l'IA (enrichment/enrich.ts).
export async function publishToFeed(env: Env, t: IssuerTenderRow, orgName: string, buyerId: string | null, logoKey: string | null, test = false): Promise<void> {
  const tenderId = t.tender_id!;
  let pdfKey: string | null = null;
  let pdfHash: string | null = null;
  if (t.doc_key) {
    const object = await env.FILES.get(t.doc_key);
    if (!object) throw new Error(`document introuvable : ${t.doc_key}`);
    const bytes = await object.arrayBuffer();
    pdfKey = `pdfs/${SOURCE}/${tenderId}.pdf`;
    pdfHash = await sha256Hex(bytes);
    await env.PDFS.put(pdfKey, bytes, { httpMetadata: { contentType: "application/pdf" } });
  }

  // Image copiée comme le document : le compartiment de l'émetteur reste privé, celui du fil est servi par le worker tenders.
  let imageKey: string | null = null;
  if (t.image_key) {
    const image = await env.FILES.get(t.image_key);
    if (!image) throw new Error(`image introuvable : ${t.image_key}`);
    imageKey = `images/${SOURCE}/${tenderId}/carte.${t.image_key.split(".").pop()}`;
    await env.PDFS.put(imageKey, await image.arrayBuffer(), { httpMetadata: { contentType: image.httpMetadata?.contentType ?? "image/jpeg" } });
  }
  const card = JSON.stringify({ org: orgName, logoKey, imageKey, requiredDocs: parseList(t.required_docs), criteria: parseCriteria(t.criteria) });

  await env.TENDERS_DB.prepare(
    `INSERT OR IGNORE INTO tenders
      (id, reference, title, description, buyer, buyer_id, source, source_url, region, sector, procurement_type, market_type,
       published_at, deadline_at, pdf_url, pdf_hash, status, notice_type, official_facts, issuer_card)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'appel_offres', date('now'), ?, ?, ?, ?, 'opportunity', ?, ?)`
  )
    .bind(
      tenderId,
      t.reference,
      t.title,
      t.description || null,
      orgName,
      buyerId,
      SOURCE,
      `${env.FRONTEND_URL}/ao/${tenderId}`,
      t.region,
      t.sector,
      t.procurement_type,
      t.deadline_at ? t.deadline_at.slice(0, 10) : null,
      pdfKey,
      pdfHash,
      test ? "test" : "active",
      officialFacts(t, orgName),
      card
    )
    .run();

  if (pdfKey) await env.ENRICHMENT_QUEUE.send({ tenderId, pdfKey });
  else await env.ENRICHMENT_QUEUE.send({ tenderId, pdfKey: "", ocrText: `${t.title}\n\n${t.description}` });
}

// Répercute sur la carte du fil un report de date limite, un changement de mode de dépôt ou de contact, une clôture ou une annulation.
export async function updateFeedTender(env: Env, t: IssuerTenderRow, orgName: string): Promise<void> {
  if (!t.tender_id) return;
  const status = t.status === "cancelled" ? "cancelled" : t.status === "closed" ? "closed" : "active";
  await env.TENDERS_DB.prepare(
    `UPDATE tenders SET deadline_at = ?1, official_facts = ?2, status = CASE WHEN status = 'test' AND ?3 = 'active' THEN 'test' ELSE ?3 END, updated_at = datetime('now') WHERE id = ?4 AND source = ?5`
  )
    .bind(t.deadline_at ? t.deadline_at.slice(0, 10) : null, officialFacts(t, orgName), status, t.tender_id, SOURCE)
    .run();
}
