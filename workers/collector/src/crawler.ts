import { proxiedFetch } from "./proxy";
import type { Env } from "./types";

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

// Récupération JSON dédiée avec contournement de CAPTCHA/anti-bot via Cloudflare Browser Rendering (Puppeteer),
// avec fallback automatique sur l'API WebScraping.AI si une clé est configurée en secret (env.WEBSCRAPING_AI_KEY).
export async function fetchJsonWithBrowser<T>(env: Env, url: string): Promise<T> {
  if (!env.MYBROWSER) {
    throw new Error("Le binding MYBROWSER n'est pas configuré dans wrangler.toml.");
  }
  const puppeteer = (await import("@cloudflare/puppeteer")).default;
  const browser = await puppeteer.launch(env.MYBROWSER);
  try {
    const page = await browser.newPage();
    await page.setUserAgent(USER_AGENT);
    await page.goto(url, { waitUntil: "networkidle0", timeout: 45000 });

    // Cette fonction s'exécute DANS le navigateur (où `document` existe), pas dans le worker : le typage du worker n'a pas
    // la bibliothèque DOM, d'où le passage par `globalThis` (même objet que `window` côté navigateur).
    const content = await page.evaluate(() => {
      const { body } = (globalThis as unknown as { document: { body: { innerText?: string; textContent?: string | null } } }).document;
      return body.innerText || body.textContent || "";
    });
    return JSON.parse(content) as T;
  } finally {
    await browser.close();
  }
}

export async function fetchJsonWithWebScrapingAI<T>(apiKey: string, url: string): Promise<T> {
  const apiUrl = new URL("https://api.webscraping.ai/html");
  apiUrl.searchParams.set("api_key", apiKey);
  apiUrl.searchParams.set("url", url);
  apiUrl.searchParams.set("js", "true");
  apiUrl.searchParams.set("proxy", "datacenter");

  const response = await fetch(apiUrl.toString(), {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!response.ok) {
    throw new Error(`WebScraping.AI HTTP ${response.status} pour ${url}`);
  }
  const text = await response.text();
  return JSON.parse(text) as T;
}

export async function fetchJsonWithFallback<T>(env: Env, url: string): Promise<T> {
  try {
    return await fetchJsonWithBrowser<T>(env, url);
  } catch (browserErr) {
    console.log(
      JSON.stringify({
        level: "warn",
        worker: "collector",
        message: `Browser Rendering a échoué (${String(browserErr)}), tentative secours via WebScraping.AI pour ${url}`,
      })
    );

    if (env.WEBSCRAPING_AI_KEY) {
      return await fetchJsonWithWebScrapingAI<T>(env.WEBSCRAPING_AI_KEY, url);
    }

    throw browserErr;
  }
}
