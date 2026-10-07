import type { Env } from "./types";

// Modèle vision pour l'OCR (validé le 24 sept. 2026 sur un vrai AO scanné — transcription
// quasi fidèle). Moondream 3 (@cf/moondream/moondream3.1-9B-A2B) a été essayé en premier :
// bug Cloudflare confirmé (renvoie systématiquement un objet vide, signalé sur leur forum
// communautaire). Llama Vision exige une acceptation unique de la licence communautaire
// Meta (prompt "agree" sans image) avant le premier usage réel — déjà faite sur ce compte.
const MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

// Garde-fou anti-hallucination (07/10/2026, cas réel src_armp_30306/30307) : un modèle de vision peut avoir
// "mémorisé" une image publiée ailleurs sur le web (ex. le même avis scanné republié sur un autre site) et
// répondre par un lien markdown vers cette image au lieu de transcrire le texte visible demandé. Une réponse
// qui n'est QUE un ou plusieurs liens `![...]()`` (avec ou sans espaces autour), sans aucun texte transcrit,
// n'est jamais une vraie transcription — on la rejette plutôt que de l'enregistrer comme si c'était le texte
// du document. Partagé entre les trois fournisseurs OCR (Workers AI local, renfort EF, DeepSeek).
const MARKDOWN_IMAGE_ONLY = /^(\s*!\[[^\]]*\]\([^)]*\)\s*)+$/;
export function isPlausibleOcrText(text: string): boolean {
  return !MARKDOWN_IMAGE_ONLY.test(text);
}

export async function ocrImage(env: Env, imageBase64: string): Promise<string> {
  // Ce modèle prend l'image en tableau d'octets (pas une data URI comme la plupart des
  // autres modèles Workers AI) — format spécifique à vérifier à chaque nouveau modèle.
  const bytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));

  const result = (await env.AI.run(MODEL as never, {
    image: [...bytes],
    prompt:
      "Transcris intégralement et fidèlement tout le texte visible dans cette image, dans l'ordre de lecture naturel. Ne décris pas l'image, ne résume pas — reproduis le texte tel quel.",
    max_tokens: 2048,
  } as never)) as { response?: string };

  return result.response ?? "";
}
