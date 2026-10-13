// Garde-fou anti-hallucination (07/10/2026, cas réel src_armp_30306/30307) : deux chemins différents
// d'extraction de texte peuvent, face à une image qu'ils ont "mémorisée" ailleurs sur le web (ex. le même
// avis scanné republié sur un autre site), répondre par un lien markdown vers cette image au lieu du texte
// réellement demandé — l'OCR par vision (ocr-image.ts) ET `env.AI.toMarkdown` (extract-pdf.ts, la conversion
// PDF->texte native et gratuite, découverte comme source du même problème après coup). Une réponse qui n'est
// QUE un ou plusieurs liens `![...]()` (avec ou sans espaces autour), sans aucun texte réel, n'est jamais une
// vraie transcription — on la rejette plutôt que de l'enregistrer comme si c'était le texte du document.
const MARKDOWN_IMAGE_ONLY = /^(\s*!\[[^\]]*\]\([^)]*\)\s*)+$/;

export function isPlausibleExtractedText(text: string): boolean {
  return !MARKDOWN_IMAGE_ONLY.test(text);
}
