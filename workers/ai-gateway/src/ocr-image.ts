import type { Env } from "./types";

// Modèle vision pour l'OCR (validé le 24 sept. 2026 sur un vrai AO scanné — transcription
// quasi fidèle). Moondream 3 (@cf/moondream/moondream3.1-9B-A2B) a été essayé en premier :
// bug Cloudflare confirmé (renvoie systématiquement un objet vide, signalé sur leur forum
// communautaire). Llama Vision exige une acceptation unique de la licence communautaire
// Meta (prompt "agree" sans image) avant le premier usage réel — déjà faite sur ce compte.
const MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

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
