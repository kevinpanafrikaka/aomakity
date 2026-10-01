import { proxiedFetch } from "./proxy";

// Identification honnête de nos requêtes (annoncée aux sources, ex. dans le message à la DGCMP). L'adresse est celle du site réel ; à remplacer
// par aomakity.com à l'achat du domaine. Ne pas y mettre PaanaHub.
const USER_AGENT = "AOMakity/1.0 (+https://frontend.makony.workers.dev; contact: kevinkandet05@gmail.com)";
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 1500;

export interface FetchedPage {
  url: string;
  html: string;
  status: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Requête HTTP avec quelques tentatives en cas d'échec temporaire (site lent, erreur
// réseau). N'échoue définitivement qu'après MAX_ATTEMPTS essais.
async function fetchWithRetry(url: string, extraHeaders?: Record<string, string>): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await proxiedFetch(url, {
        headers: { "User-Agent": USER_AGENT, ...extraHeaders },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} pour ${url}`);
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_ATTEMPTS) {
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  throw new Error(
    `Échec de récupération de ${url} après ${MAX_ATTEMPTS} tentatives : ${String(lastError)}`
  );
}

export async function fetchPage(url: string): Promise<FetchedPage> {
  const response = await fetchWithRetry(url);
  const html = await response.text();
  return { url, html, status: response.status };
}

// Pour les sources qui exposent une API JSON (ex: l'endpoint admin-ajax.php de WPFD côté
// ARMP, ou l'API REST Supabase côté O'boulot qui exige un header apikey) plutôt que du
// HTML à scraper. extraHeaders optionnel pour ne pas casser les appels existants (ARMP).
export async function fetchJson<T>(url: string, extraHeaders?: Record<string, string>): Promise<T> {
  const response = await fetchWithRetry(url, extraHeaders);
  return response.json() as Promise<T>;
}

// Requête POST de formulaire (sites à l'ancienne, ex. Telemo : les fiches s'ouvrent par un formulaire, pas par une adresse).
export async function postForm(url: string, fields: Record<string, string>): Promise<FetchedPage> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await proxiedFetch(url, {
        method: "POST",
        headers: { "User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields).toString(),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} pour ${url}`);
      return { url, html: await response.text(), status: response.status };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS * attempt);
    }
  }
  throw new Error(`Échec de récupération de ${url} après ${MAX_ATTEMPTS} tentatives : ${String(lastError)}`);
}
