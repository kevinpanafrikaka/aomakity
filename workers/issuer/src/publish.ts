import type { Env, IssuerTenderRow } from "./types";

const SOURCE = "src_aomakity";

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function formatDeadline(deadline: string): string {
  const [date = "", time = "23:59"] = deadline.split(" ");
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y} à ${time.replace(":", " h ")} (heure de Conakry)`;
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
export async function publishToFeed(env: Env, t: IssuerTenderRow, orgName: string, buyerId: string | null): Promise<void> {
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

  await env.TENDERS_DB.prepare(
    `INSERT OR IGNORE INTO tenders
      (id, reference, title, description, buyer, buyer_id, source, source_url, region, sector, procurement_type, market_type,
       published_at, deadline_at, pdf_url, pdf_hash, status, notice_type, official_facts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'appel_offres', date('now'), ?, ?, ?, 'active', 'opportunity', ?)`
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
      officialFacts(t, orgName)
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
    `UPDATE tenders SET deadline_at = ?, official_facts = ?, status = ?, updated_at = datetime('now') WHERE id = ? AND source = ?`
  )
    .bind(t.deadline_at ? t.deadline_at.slice(0, 10) : null, officialFacts(t, orgName), status, t.tender_id, SOURCE)
    .run();
}
