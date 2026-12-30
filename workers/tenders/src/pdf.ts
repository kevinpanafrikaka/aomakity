import type { Env } from "./types";

export async function getTenderPdf(env: Env, id: string): Promise<Response> {
  const tender = await env.DB.prepare(`SELECT pdf_url FROM tenders WHERE id = ?`).bind(id).first<{ pdf_url: string | null }>();

  if (!tender?.pdf_url) {
    return Response.json({ ok: false, error: { code: "not_found", message: "PDF introuvable" } }, { status: 404 });
  }

  // pdf_url stocke en réalité la clé R2 (pdfs/{source}/{id}.pdf), pas une URL externe —
  // voir extractor/src/store.ts, qui télécharge le PDF une fois pour toutes à la collecte.
  const object = await env.PDFS.get(tender.pdf_url);
  if (!object) {
    return Response.json({ ok: false, error: { code: "not_found", message: "PDF introuvable dans le stockage" } }, { status: 404 });
  }

  return new Response(object.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${id}.pdf"`,
    },
  });
}

// Pages d'une annonce publiée en images (224 Business) : GET /tenders/:id/images/:n, n à partir de 1. Publiques comme le
// PDF ; le contenu ne change jamais pour une clé donnée, donc cache long.
export async function getTenderImage(env: Env, id: string, n: string): Promise<Response> {
  const index = Number(n) - 1;
  const row = await env.DB.prepare(`SELECT image_keys, json_extract(issuer_card, '$.imageKey') AS card_image FROM tenders WHERE id = ? AND status IN ('active', 'test')`).bind(id).first<{ image_keys: string | null; card_image: string | null }>();
  let keys: string[] = [];
  try {
    keys = row?.image_keys ? (JSON.parse(row.image_keys) as string[]) : [];
  } catch {
    keys = [];
  }
  // AO publié sur AOMakity : une seule image, celle de la carte.
  if (row?.card_image) keys = [row.card_image];
  const key = Number.isInteger(index) && index >= 0 ? keys[index] : undefined;
  if (!key) return new Response("Introuvable", { status: 404 });
  const object = await env.PDFS.get(key);
  if (!object) return new Response("Introuvable", { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ---- PDF assemblé à partir des pages d'une annonce en images (30/09/2026) ----
// Une annonce publiée en images (224 Business, pièces jointes O'boulot) se télécharge en un seul PDF, une page par image. Les JPEG
// sont incorporés tels quels (filtre DCTDecode) : aucun décodage ni compression, donc très peu de calcul. Les autres formats
// (PNG, WebP, GIF, AVIF, JPEG CMJN) sont d'abord convertis en JPEG par le service d'images de Cloudflare.
function jpegInfo(bytes: Uint8Array): { width: number; height: number; components: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1] as number;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = ((bytes[i + 2] as number) << 8) | (bytes[i + 3] as number);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return {
        height: ((bytes[i + 5] as number) << 8) | (bytes[i + 6] as number),
        width: ((bytes[i + 7] as number) << 8) | (bytes[i + 8] as number),
        components: bytes[i + 9] as number,
      };
    }
    i += 2 + length;
  }
  return null;
}

export async function getTenderImagesPdf(env: Env, id: string): Promise<Response> {
  const row = await env.DB.prepare(`SELECT image_keys FROM tenders WHERE id = ? AND status = 'active'`).bind(id).first<{ image_keys: string | null }>();
  let keys: string[] = [];
  try {
    keys = row?.image_keys ? (JSON.parse(row.image_keys) as string[]) : [];
  } catch {
    keys = [];
  }
  const images: Array<{ bytes: Uint8Array; width: number; height: number; components: number }> = [];
  for (const key of keys.slice(0, 20)) {
    const object = await env.PDFS.get(key);
    if (!object) continue;
    let bytes = new Uint8Array(await object.arrayBuffer());
    let info = jpegInfo(bytes);
    const embeddable = (i: ReturnType<typeof jpegInfo>) => !!i && (i.components === 1 || i.components === 3) && i.width > 0 && i.height > 0;
    if (!embeddable(info)) {
      // PNG, WebP, GIF, AVIF, JPEG CMJN… : convertis en JPEG ordinaire par le service d'images de Cloudflare (30/09/2026).
      try {
        const converted = await env.IMAGES.input(new Response(bytes).body as ReadableStream)
          .transform({ width: 1800, fit: "scale-down" })
          .output({ format: "image/jpeg", quality: 85 });
        bytes = new Uint8Array(await converted.response().arrayBuffer());
        info = jpegInfo(bytes);
      } catch {
        info = null; // image illisible : ignorée, les autres pages restent
      }
    }
    if (info && embeddable(info)) images.push({ bytes, ...info });
  }
  if (images.length === 0) return new Response("Introuvable", { status: 404 });

  // Construction : 1 = catalogue, 2 = arbre des pages, puis 3 objets par image (page, contenu, image).
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: Uint8Array | string) => {
    const data = typeof part === "string" ? enc.encode(part) : part;
    chunks.push(data);
    length += data.length;
  };
  const begin = (n: number) => {
    offsets[n] = length;
  };

  push("%PDF-1.4\n");
  begin(1);
  push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const pageRefs = images.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  begin(2);
  push(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs}] /Count ${images.length} >>\nendobj\n`);

  images.forEach((image, i) => {
    const pageObj = 3 + i * 3;
    const contentObj = pageObj + 1;
    const imageObj = pageObj + 2;
    const pageWidth = 595; // largeur A4 en points ; la hauteur suit les proportions de l'image
    const pageHeight = Math.round((pageWidth * image.height) / image.width);
    begin(pageObj);
    push(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );
    const content = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Im0 Do Q`;
    begin(contentObj);
    push(`${contentObj} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
    begin(imageObj);
    push(
      `${imageObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /${image.components === 1 ? "DeviceGray" : "DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.bytes.length} >>\nstream\n`
    );
    push(image.bytes);
    push("\nendstream\nendobj\n");
  });

  const total = 3 + images.length * 3;
  const xrefAt = length;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) xref += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  push(xref + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) {
    out.set(chunk, position);
    position += chunk.length;
  }
  return new Response(out, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${id}.pdf"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
