import { translateProject } from "./translate-project";
import type { EnrichmentQueueMessage, Env } from "./types";
import { noticeKindFromText, processNotice } from "./notice";
import { findDeadlineInText, looksLikeGarbledDeadline } from "./deadline-regex";
import { focusText } from "./text-focus";
import { FACTS_MARKER, withOfficialFacts } from "./official-facts";
import { classifyProcurementType, datesIn, extractDeadline, extractPdfText, generateTitle, summarizeAndClassify } from "./ai-gateway-client";
import { embedTender } from "./embed";
import { writeContexte, writeDetails } from "./details";
import { markIfDuplicate } from "./dedupe";

// En dessous de ce seuil, le texte extrait du PDF est considéré comme non exploitable
// (PDF scanné/image sans couche texte — env.AI.toMarkdown ne fait pas d'OCR) plutôt que
// comme un AO légitimement très court.
const MIN_TEXT_LENGTH = 200;

// Une date limite doit (1) figurer telle quelle dans le texte du document (jamais une date « devinée » par l'IA) et (2) ne pas être
// absurdement antérieure à la publication. Avant le 30/09/2026 toute date <= publication était rejetée, ce qui laissait « non
// précisée » des avis ARMP légitimes publiés tardivement (date limite le 22/08/2025, mise en ligne le 09/09/2025).
function plausibleDeadline(deadline: string | null, publishedAt: string | null, text?: string): string | null {
  if (!deadline) return null;
  if (text !== undefined && !datesIn(text).has(deadline)) return null;
  if (publishedAt) {
    const floor = new Date(publishedAt);
    floor.setUTCDate(floor.getUTCDate() - 400);
    if (!Number.isNaN(floor.getTime()) && deadline < floor.toISOString().slice(0, 10)) return null;
  }
  return deadline;
}

export async function enrichTender(env: Env, message: EnrichmentQueueMessage): Promise<void> {
  if (message.translateProject) {
    await translateProject(env, message.translateProject);
    return;
  }
  if (message.deadlineOnly) {
    // Rattrapage de deadline_at (refait le 01/10/2026) : le document est lu EN ENTIER (texte natif, sinon OCR de toutes les pages), car la
    // date limite est souvent écrite à la dernière page. D'abord la recherche déterministe (formule « date limite de dépôt... » + date),
    // puis l'IA sur un extrait qui garde le début, la fin et les lignes de date limite.
    const row = await env.DB.prepare(`SELECT title, summary, description, published_at, deadline_at, source_text FROM tenders WHERE id = ?`)
      .bind(message.tenderId)
      .first<{ title: string; summary: string | null; description: string | null; published_at: string | null; deadline_at: string | null; source_text: string | null }>();
    if (!row || row.deadline_at) return;
    let full = message.ocrText ?? "";
    if (message.ocrText === undefined && message.pdfKey) {
      try {
        full = await extractPdfText(env, message.pdfKey);
      } catch {
        // PDF illisible : on tente quand même avec le titre, le résumé et le texte déjà conservé
      }
      if (full.trim().length < MIN_TEXT_LENGTH && !message.forceVisionOcr) {
        // Pas de texte natif exploitable : l'OCR relit toutes les pages. Vision directe (forceVisionOcr), pas le
        // conteneur Tesseract d'abord (05/10/2026) — un texte natif déjà trop court ici donnerait probablement le
        // même résultat insuffisant côté conteneur, qui privilégie aussi le texte natif par page.
        await env.OCR_QUEUE.send({ ...message, forceVisionOcr: true });
        return;
      }
    }
    if (!full.trim()) full = row.source_text ?? "";
    const text = [row.title, row.summary ?? "", row.description ?? "", full].join("\n");
    let deadline = plausibleDeadline(findDeadlineInText(text), row.published_at, text);
    if (!deadline) deadline = plausibleDeadline(await extractDeadline(env, text, row.published_at), row.published_at, text);
    // Date corrompue dans le texte natif plutôt qu'absente (05/10/2026, voir looksLikeGarbledDeadline) : « au plus
    // tard le AA 2026 à 10h » — la formule est là, le texte autour est lisible, seule la date est illisible. On
    // relit la page par l'image (vision) plutôt que d'abandonner ; message.forceVisionOcr garantit qu'on ne le
    // fait qu'une fois (si même la vision échoue, on abandonne plutôt que de boucler).
    if (!deadline && !message.forceVisionOcr && message.pdfKey && looksLikeGarbledDeadline(text)) {
      await env.OCR_QUEUE.send({ ...message, forceVisionOcr: true });
      return;
    }
    if (deadline) {
      await env.DB.prepare(`UPDATE tenders SET deadline_at = ? WHERE id = ? AND deadline_at IS NULL`).bind(deadline, message.tenderId).run();
    }
    // Le texte complet remplace un texte conservé plus court (l'ancien OCR s'arrêtait à la page 3).
    if (full.length > (row.source_text?.length ?? 0) + 200) {
      await env.DB.prepare(`UPDATE tenders SET source_text = ? WHERE id = ?`).bind(focusText(full, 100000), message.tenderId).run();
    }
    return;
  }

  if (message.titleOnly) {
    const row = await env.DB.prepare(`SELECT title, summary, buyer FROM tenders WHERE id = ?`)
      .bind(message.tenderId)
      .first<{ title: string; summary: string | null; buyer: string | null }>();
    if (!row) return;
    const title = await generateTitle(env, row.title, row.summary, row.buyer);
    if (title) await env.DB.prepare(`UPDATE tenders SET display_title = ? WHERE id = ?`).bind(title, message.tenderId).run();
    return;
  }

  if (message.noticeOnly) {
    await processNotice(env, message);
    return;
  }

  // Résumé détaillé à deux niveaux (voir details.ts) : appel à part, rattrapage possible par le même message.
  if (message.detailsOnly) {
    await writeDetails(env, message.tenderId, { refresh: message.detailsRefresh === true });
    return;
  }

  // Rattrapage du texte accrocheur seul (les rubriques déjà écrites ne sont pas touchées).
  if (message.contexteOnly) {
    await writeContexte(env, message.tenderId);
    return;
  }

  // Rattrapage des vecteurs « AO similaires » (voir embed.ts) : ni PDF, ni IA, ni notification.
  if (message.embedOnly) {
    await embedTender(env, message.tenderId);
    return;
  }

  if (message.classifyOnly) {
    // Rattrapage de procurement_type : ni PDF, ni OCR, ni notification (l'AO a déjà été enrichi).
    const row = await env.DB.prepare(`SELECT title, summary FROM tenders WHERE id = ?`)
      .bind(message.tenderId)
      .first<{ title: string; summary: string | null }>();
    if (!row) return;
    const procurementType = await classifyProcurementType(env, row.title, row.summary);
    if (procurementType) {
      await env.DB.prepare(`UPDATE tenders SET procurement_type = ? WHERE id = ?`).bind(procurementType, message.tenderId).run();
    }
    return;
  }

  // Si le worker ocr a déjà fait le travail (message rebondi depuis ocr-queue), on saute
  // l'extraction native — inutile de rappeler /extract-pdf sur un PDF déjà su scanné.
  // Rejeu à partir du texte déjà lu et conservé (source_text), sans relire le PDF ni les images.
  if (message.retext) {
    const saved = await env.DB.prepare(`SELECT source_text FROM tenders WHERE id = ?`).bind(message.tenderId).first<{ source_text: string | null }>();
    if (!saved?.source_text) return;
    message = { ...message, ocrText: saved.source_text };
  }
  let text = message.ocrText ?? (await extractPdfText(env, message.pdfKey));

  if (text.trim().length < MIN_TEXT_LENGTH) {
    if (message.ocrText !== undefined) {
      // Même l'OCR n'a rien trouvé d'exploitable (page blanche, mauvaise qualité de scan...)
      // — pas de boucle infinie vers ocr-queue, on abandonne ce tender.
      throw new Error("Texte OCR insuffisant — impossible de résumer ce tender.");
    }
    // Pas de texte natif exploitable — on bascule vers l'OCR.
    await env.OCR_QUEUE.send(message);
    return;
  }

  // Avis qui n'est pas un appel d'offres malgré son titre (attribution, liste restreinte, plan) : écarté et traité à part.
  // Avis publié sur AOMakity par son émetteur (worker issuer, 24/12/2026) : c'est un appel d'offres par construction.
  const declared = message.tenderId.startsWith("src_aomakity_");
  const kind = declared ? null : noticeKindFromText(text);
  if (kind) {
    await env.DB.prepare(`UPDATE tenders SET notice_type = ?, status = 'excluded', source_text = ?, updated_at = datetime('now') WHERE id = ? AND notice_type = 'opportunity'`)
      .bind(kind, focusText(text, 100000), message.tenderId)
      .run();
    await env.NOTICE_SELF.send({ tenderId: message.tenderId, pdfKey: message.pdfKey, ocrText: text, noticeOnly: true });
    return;
  }

  const existing = await env.DB.prepare(`SELECT buyer, published_at, official_facts FROM tenders WHERE id = ?`)
    .bind(message.tenderId)
    .first<{ buyer: string | null; published_at: string | null; official_facts: string | null }>();

  // Faits officiels de la source (fiche Telemo : dates, garantie) avant le texte du dossier, qui garde parfois d'anciennes dates.
  if (existing?.official_facts && !text.startsWith(FACTS_MARKER)) text = withOfficialFacts(existing.official_facts, text);

  const { summary, region, sector, procurementType, buyer, deadline } = await summarizeAndClassify(env, text, existing?.buyer ?? null);

  if (!summary.trim()) {
    // Réponse IA totalement vide (upstream a renvoyé "" — vu en pratique lors d'un pic de
    // retries le 28/09/2026, cause exacte non isolée) : ne jamais écrire ça en base, ça
    // écraserait un résumé/secteur déjà bons avec du vide. Mieux vaut laisser message.retry()
    // (catch de l'appelant, voir index.ts) retenter proprement.
    throw new Error("Réponse IA vide — nouvelle tentative nécessaire.");
  }

  // sector en COALESCE (comme region et buyer) : si le JSON n'a pas pu être parsé cette
  // fois-ci, parseResponse renvoie sector=null — sans ce COALESCE, un re-enrichissement raté
  // écrasait un secteur déjà correctement classé lors d'un passage précédent (trouvé le
  // 28/09/2026 sur src_jaoguinee_7584 pendant le backfill région). La classification IA reste
  // autoritaire quand elle réussit, seul l'échec est désormais protégé.
  // Date limite : celle d'O'boulot (champ officiel fiable) prime sur le texte. Celle de 224 Business (« Clôture le... » de la page, posée à l'insertion)
  // est parfois la date des questions ou de l'ouverture des plis (vu le 01/10/2026 sur 12 AO sur 29) : la date lue dans le document passe donc
  // avant, et celle de la page ne sert que de repli quand le document n'en donne pas.
  const deadlineSql = message.tenderId.startsWith("src_224business_") ? "COALESCE(?, deadline_at)" : "COALESCE(deadline_at, ?)";
  // Avis publié par l'émetteur sur AOMakity : la région, le secteur et le type qu'il a choisis priment sur l'IA (qui ne sert que de repli).
  const keep = (col: string) => (declared ? `COALESCE(${col}, ?)` : `COALESCE(?, ${col})`);
  await env.DB.prepare(
    `UPDATE tenders SET summary = ?, region = ${keep("region")}, sector = ${keep("sector")}, procurement_type = ${keep("procurement_type")}, buyer = COALESCE(buyer, ?), deadline_at = ${deadlineSql}, source_text = COALESCE(?, source_text), enriched = 1, updated_at = datetime('now') WHERE id = ?`
  )
    .bind(
      summary,
      region,
      sector,
      procurementType,
      buyer,
      // Recherche déterministe d'abord (formule explicite + date, dans TOUT le texte), puis la date proposée par l'IA.
      plausibleDeadline(findDeadlineInText(text), existing?.published_at ?? null, text) ?? plausibleDeadline(deadline, existing?.published_at ?? null, text),
      // Texte lu (PDF ou OCR) conservé (30/09/2026) : permet de refaire résumé et date limite sans relire les images.
      focusText(text, 100000),
      message.tenderId
    )
    .run();

  // L'acheteur peut venir d'être trouvé par l'IA : rattachement à sa fiche (migration 027) si le nom est connu.
  await env.DB.prepare(`UPDATE tenders SET buyer_id = (SELECT buyer_id FROM buyer_aliases WHERE alias = trim(tenders.buyer)) WHERE id = ? AND buyer_id IS NULL AND buyer IS NOT NULL`).bind(message.tenderId).run();

  // Doublon d'un AO arrivé avant (autre source ou même source) : masqué, sans alerte ni détails (voir dedupe.ts).
  if (await markIfDuplicate(env, message.tenderId)) return;

  // ARMP : titres = noms de fichier, un titre lisible est écrit à partir du résumé (échec sans conséquence).
  if (message.tenderId.startsWith("src_armp_")) {
    try {
      const t = await env.DB.prepare(`SELECT title, buyer FROM tenders WHERE id = ?`).bind(message.tenderId).first<{ title: string; buyer: string | null }>();
      const readable = t ? await generateTitle(env, t.title, summary, t.buyer) : null;
      if (readable) await env.DB.prepare(`UPDATE tenders SET display_title = ? WHERE id = ?`).bind(readable, message.tenderId).run();
    } catch {
      // le titre d'origine reste affiché
    }
  }

  // Vecteur de sens pour « AO similaires » : un échec ne doit jamais bloquer l'alerte (le rattrapage embedOnly le refera).
  try {
    await embedTender(env, message.tenderId);
  } catch (error) {
    console.log(JSON.stringify({ level: "warn", worker: "enrichment", tenderId: message.tenderId, message: `embedding : ${error}` }));
  }

  // Détails du résumé : message séparé (jamais bloquant pour l'alerte), seulement si assez de texte a été lu.
  if (text.length >= 600) await env.NOTICE_SELF.send({ tenderId: message.tenderId, pdfKey: message.pdfKey, detailsOnly: true });

  // AO de test (essai complet) : résumé comme les autres, mais aucune alerte.
  const row = await env.DB.prepare(`SELECT status FROM tenders WHERE id = ?`).bind(message.tenderId).first<{ status: string }>();
  if (row?.status !== "test") await env.NOTIFICATION_QUEUE.send({ tenderId: message.tenderId });
}
