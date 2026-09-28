import type { Env } from "./types";

// env.AI.toMarkdown renvoie toujours un en-tête "## Metadata" (propriétés du fichier PDF —
// Creator, CreationDate...) même quand le PDF est un scan pur sans aucun texte réel dans
// ses pages. Si on ne gardait pas que la section "## Contents", un PDF scanné vide passerait
// le test de longueur minimale côté enrich.ts à cause de ce bloc de métadonnées à lui seul.
function extractContentOnly(markdown: string): string {
  const marker = "## Contents";
  const idx = markdown.indexOf(marker);
  const contentSection = idx === -1 ? markdown : markdown.slice(idx + marker.length);
  return contentSection
    .replace(/^###\s*Page\s*\d+\s*$/gm, "") // retire les en-têtes "### Page N", ne garde que le texte de page
    .trim();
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
  return first?.format === "markdown" ? extractContentOnly(first.data) : "";
}
