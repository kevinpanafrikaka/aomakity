import type { Env } from "./types";
import { isPlausibleExtractedText } from "./text-sanity";

// env.AI.toMarkdown renvoie toujours un en-tête "## Metadata" (propriétés du fichier PDF —
// Creator, CreationDate...) même quand le PDF est un scan pur sans aucun texte réel dans
// ses pages. Si on ne gardait pas que la section "## Contents", un PDF scanné vide passerait
// le test de longueur minimale côté enrich.ts à cause de ce bloc de métadonnées à lui seul.
// Plafond avant les regex. Il était à 60 000 caractères à cause de la limite CPU du plan Free (« exceeded CPU time limit »,
// 30/09/2026) ; relevé le 01/10/2026 avec le plan Workers Paid (30 s de CPU), car une date limite écrite à la fin d'un long document
// doit être lue. Les appelants réduisent ensuite le texte avec focusText (début, fin, lignes de date limite).
const MAX_MARKDOWN_CHARS = 400000;

function extractContentOnly(fullMarkdown: string): string {
  const markdown = fullMarkdown.slice(0, MAX_MARKDOWN_CHARS + 2000);
  const marker = "## Contents";
  const idx = markdown.indexOf(marker);
  const contentSection = idx === -1 ? markdown : markdown.slice(idx + marker.length);
  return contentSection
    .replace(/^###\s*Page\s*\d+\s*$/gm, "") // retire les en-têtes "### Page N", ne garde que le texte de page
    .trim()
    .slice(0, MAX_MARKDOWN_CHARS);
}

// Extrait le texte d'un PDF déjà stocké dans R2 (makony-pdfs) via env.AI.toMarkdown —
// gratuit pour la conversion de texte natif. Ne fait PAS d'OCR : un PDF scanné (image)
// renvoie une chaîne vide — c'est à l'appelant (enrichment) de détecter ce cas et de
// basculer vers ocr-queue plutôt que de résumer du vide.
export async function extractPdfText(env: Env, pdfKey: string): Promise<string> {
  const object = await env.PDFS.get(pdfKey);
  if (!object) {
    throw new Error(`PDF introuvable dans R2 : ${pdfKey}`);
  }

  const bytes = await object.arrayBuffer();
  const result = await env.AI.toMarkdown([
    { name: "tender.pdf", blob: new Blob([bytes], { type: "application/pdf" }) },
  ]);

  const first = result[0];
  const text = first?.format === "markdown" ? extractContentOnly(first.data) : "";
  // Garde-fou anti-hallucination (07/10/2026, cas réel src_armp_30306/30307) : toMarkdown peut renvoyer un
  // lien markdown vers une image publiée ailleurs sur le web au lieu du texte du document (voir text-sanity.ts).
  // Traité comme une absence de texte natif : l'appelant (enrich.ts) bascule alors vers l'OCR, qui lit le
  // vrai contenu de l'image plutôt que ce lien halluciné.
  return isPlausibleExtractedText(text) ? text : "";
}
