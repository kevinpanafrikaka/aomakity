import puppeteer from "@cloudflare/puppeteer";
// Ne dépend que du binding navigateur : ce module est aussi utilisé par ocr-render-ef (compte Efficience Globale).
export interface BrowserEnv {
  BROWSER: Fetcher;
}

// Déclarations pures-types : ce code s'exécute réellement dans le navigateur piloté par
// Puppeteer (page.evaluate sérialise la fonction et l'exécute côté Chrome), pas dans le
// Worker — un tsconfig Workers n'a pas la lib "dom", donc TypeScript ne connaît pas ces
// globales sans cette déclaration locale.
declare const window: { pdfjsLib: any } & Record<string, any>;
declare const document: any;

interface RenderResult {
  ok: boolean;
  numPages?: number;
  error?: string;
}

// btoa() seul déborde sur des fichiers de plusieurs centaines de Ko (limite d'arguments de
// String.fromCharCode) — on chunk la conversion.
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Browser Rendering (plan Free) n'autorise qu'un nouveau navigateur toutes les 20 secondes : un lancement
// trop rapproché du précédent renvoie "429 Rate limit exceeded" (constaté le 29/09/2026, docs Cloudflare).
// Plutôt que d'échouer et de brûler une tentative de la file, on attend un peu et on relance dans la même
// invocation (l'attente est du temps d'horloge, pas du temps de calcul). Le quota journalier (10 min/jour)
// renvoie un autre message ("time limit exceeded for today") : on ne réessaie pas ici, voir index.ts.
const LAUNCH_ATTEMPTS = 2;
const LAUNCH_WAIT_MS = 22000;

async function launchBrowser(env: BrowserEnv) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await puppeteer.launch(env.BROWSER);
    } catch (err) {
      const rateLimited = String(err).includes("Rate limit exceeded");
      if (!rateLimited || attempt >= LAUNCH_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, LAUNCH_WAIT_MS));
    }
  }
}

// Rend chaque page d'un PDF (déjà en mémoire) en image PNG via PDF.js dans un <canvas> —
// le plugin PDF natif de Chrome ne fonctionne pas de façon fiable en headless sur Browser
// Rendering (bug connu, cloudflare/workers-sdk#7301 : net::ERR_ABORTED en navigation
// directe, page blanche via <embed>). Une seule session de navigateur pour tout le
// document (plus économe que d'en relancer une par page).
export async function renderPdfPages(env: BrowserEnv, pdfBytes: ArrayBuffer, maxPages: number): Promise<Buffer[]> {
  const pdfBase64 = arrayBufferToBase64(pdfBytes);

  const html = `<!DOCTYPE html><html><body style="margin:0">
<canvas id="c"></canvas>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</body></html>`;

  const browser = await launchBrowser(env);
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });
    await page.waitForFunction("typeof pdfjsLib !== 'undefined'", { timeout: 10000 });

    const docInfo: RenderResult = await page.evaluate(
      async (base64: string) => {
        try {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
          window.__pdf = pdf; // conservé entre cet appel et les rendus page par page
          return { ok: true, numPages: pdf.numPages };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
      pdfBase64
    );

    if (!docInfo.ok) {
      throw new Error(`Chargement PDF échoué : ${docInfo.error}`);
    }

    const pageCount = Math.min(docInfo.numPages ?? 0, maxPages);
    const screenshots: Buffer[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const renderResult: RenderResult = await page.evaluate(async (targetPage: number) => {
        try {
          const pdfPage = await window.__pdf.getPage(targetPage);
          const viewport = pdfPage.getViewport({ scale: 2 });
          const canvas = document.getElementById("c");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext("2d");
          await pdfPage.render({ canvasContext: ctx, viewport }).promise;
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      }, pageNum);

      if (!renderResult.ok) {
        throw new Error(`Rendu de la page ${pageNum} échoué : ${renderResult.error}`);
      }

      const canvas = await page.$("#c");
      const screenshot = (await canvas!.screenshot()) as Buffer;
      screenshots.push(screenshot);
    }

    return screenshots;
  } finally {
    await browser.close();
  }
}
