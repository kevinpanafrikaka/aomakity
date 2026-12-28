// Image d'un appel d'offres (28/12/2026) : paysage 16:9, 1 280 × 720 px au moins. Le recadrage se fait ici, à l'écran ;
// le worker issuer revérifie le type, les dimensions et le format d'après les octets du fichier.
const WIDTH = 1280;
const HEIGHT = 720;
const RATIO = WIDTH / HEIGHT;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function openTenderImage(file: File): Promise<ImageBitmap> {
  if (!TYPES.includes(file.type)) throw new Error("Choisis une image JPG, PNG ou WebP.");
  if (file.size > MAX_BYTES) throw new Error("L'image dépasse 5 Mo.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Ce fichier n'est pas une image lisible.");
  }
  // La partie 16:9 gardée doit faire au moins 1 280 × 720 : on n'agrandit jamais une petite image.
  if (bitmap.width < WIDTH || bitmap.height < HEIGHT) {
    const size = `${bitmap.width} × ${bitmap.height}`;
    bitmap.close();
    throw new Error(`Image trop petite (${size}). Il faut au moins ${WIDTH} × ${HEIGHT} pixels.`);
  }
  return bitmap;
}

// Rectangle 16:9 le plus grand possible. `position` (0 à 1) le place sur le côté qui dépasse.
export function cropArea(width: number, height: number, position: number) {
  const wide = width / height > RATIO;
  const w = wide ? height * RATIO : width;
  const h = wide ? height : width / RATIO;
  return { x: (width - w) * position, y: (height - h) * position, w, h, horizontal: wide, free: Math.max(width - w, height - h) > 1 };
}

function makeCanvas(): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Ton navigateur ne peut pas préparer cette image.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

async function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) throw new Error("Impossible de préparer cette image.");
  return blob;
}

export async function cropTenderImage(bitmap: ImageBitmap, position: number): Promise<Blob> {
  const { canvas, context } = makeCanvas();
  const area = cropArea(bitmap.width, bitmap.height, position);
  context.drawImage(bitmap, area.x, area.y, area.w, area.h, 0, 0, WIDTH, HEIGHT);
  return toBlob(canvas);
}

// Logo de l'entreprise centré sur fond blanc, au format des cartes.
export async function logoTenderImage(url: string): Promise<Blob> {
  // « reload » : la copie en cache vient d'une balise <img>, sans l'autorisation CORS nécessaire au canvas.
  const response = await fetch(url, { cache: "reload" });
  if (!response.ok) throw new Error("Impossible de charger ton logo. Réessaie.");
  const bitmap = await createImageBitmap(await response.blob());
  const { canvas, context } = makeCanvas();
  const scale = Math.min(360 / bitmap.width, 360 / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  context.drawImage(bitmap, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
  bitmap.close();
  return toBlob(canvas);
}
