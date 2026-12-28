// Image d'un appel d'offres (28/12/2026) : format contrôlé d'après les octets du fichier, jamais d'après son nom.
// Le site recadre l'image avant l'envoi ; ce contrôle reste la règle. Il ne sait pas dire si la photo a un rapport avec l'avis.
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 Mo
export const MIN_WIDTH = 1280;
export const MIN_HEIGHT = 720;
const RATIO = 16 / 9;

export interface ImageInfo {
  ext: "png" | "jpg" | "webp";
  type: string;
  width: number;
  height: number;
}

const ascii = (b: Uint8Array, at: number, length: number) => String.fromCharCode(...b.subarray(at, at + length));

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i += 1; // octet de remplissage
      continue;
    }
    // SOF0 à SOF15 portent les dimensions ; C4, C8 et CC sont d'autres segments.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
    }
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 30) return null;
  const kind = ascii(b, 12, 4);
  if (kind === "VP8X") {
    return { width: 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), height: 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)) };
  }
  if (kind === "VP8L") {
    return { width: 1 + (b[21]! | ((b[22]! & 0x3f) << 8)), height: 1 + ((b[22]! >> 6) | (b[23]! << 2) | ((b[24]! & 0x0f) << 10)) };
  }
  if (kind === "VP8 ") {
    return { width: (b[26]! | (b[27]! << 8)) & 0x3fff, height: (b[28]! | (b[29]! << 8)) & 0x3fff };
  }
  return null;
}

export function readImage(b: Uint8Array): ImageInfo | null {
  if (b.length > 24 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && ascii(b, 12, 4) === "IHDR") {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { ext: "png", type: "image/png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    const size = jpegSize(b);
    return size && { ext: "jpg", type: "image/jpeg", ...size };
  }
  if (b.length > 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") {
    const size = webpSize(b);
    return size && { ext: "webp", type: "image/webp", ...size };
  }
  return null;
}

// 1 % de tolérance sur le format : un recadrage au pixel près n'est pas toujours exactement 16:9.
export const isLandscape = (info: ImageInfo) => Math.abs(info.width / info.height / RATIO - 1) <= 0.01;
