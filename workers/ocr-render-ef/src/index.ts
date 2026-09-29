// Renfort de ocr (Makony) hébergé sur le compte Cloudflare Efficience Globale : le quota Browser Rendering
// gratuit (10 min/jour, 1 nouveau navigateur / 20 s) est par compte, donc ce worker en fournit un second
// quand celui de Makony refuse. Sans état : il reçoit un PDF, renvoie les pages en PNG (base64). Appelé en
// HTTPS (pas de service binding entre comptes), protégé par un secret partagé.
import { renderPdfPages } from "../../ocr/src/render-pdf";

interface Env {
  BROWSER: Fetcher;
  SHARED_SECRET: string;
}

// Un PDF d'AO fait quelques Mo ; au-delà c'est un abus ou un bug.
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_PAGES_LIMIT = 5;

async function isAuthorized(request: Request, env: Env): Promise<boolean> {
  if (!env.SHARED_SECRET) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(request.headers.get("Authorization") ?? "")),
    crypto.subtle.digest("SHA-256", enc.encode(`Bearer ${env.SHARED_SECRET}`)),
  ]);
  const av = new Uint8Array(a);
  const bv = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < av.length; i++) diff |= av[i]! ^ bv[i]!;
  return diff === 0;
}

function toBase64(buffer: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < buffer.length; i += 8192) binary += String.fromCharCode(...buffer.subarray(i, i + 8192));
  return btoa(binary);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") return Response.json({ ok: true });
    if (request.method !== "POST" || url.pathname !== "/render") {
      return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
    }
    if (!(await isAuthorized(request, env))) {
      return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
    }

    const pdf = await request.arrayBuffer();
    if (pdf.byteLength === 0 || pdf.byteLength > MAX_PDF_BYTES) {
      return Response.json({ ok: false, error: { code: "bad_request", message: "PDF vide ou trop gros" } }, { status: 400 });
    }
    const max = Math.min(Math.max(Number(url.searchParams.get("max")) || 3, 1), MAX_PAGES_LIMIT);

    try {
      const pages = await renderPdfPages(env, pdf, max);
      return Response.json({ ok: true, pages: pages.map((p) => toBase64(new Uint8Array(p))) });
    } catch (err) {
      // Le message est relayé tel quel : ocr y reconnaît "Rate limit exceeded" / "time limit exceeded for today".
      return Response.json({ ok: false, error: { code: "render_failed", message: String(err) } }, { status: 502 });
    }
  },
};
