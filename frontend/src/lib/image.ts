// Prépare une image choisie par l'utilisateur : recadrage au carré (centre) et réduction à `size` px, exportée en WebP
// (ou JPEG si le navigateur ne sait pas). Le serveur n'accepte que de petites images, donc tout passe par ici.
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

export const IMAGE_ACCEPT = ACCEPTED.join(",");

export async function prepareSquareImage(file: File, size = 256): Promise<Blob> {
  if (!ACCEPTED.includes(file.type)) throw new Error("Format non pris en charge : choisis une image JPEG, PNG ou WebP.");
  if (file.size > MAX_INPUT_BYTES) throw new Error("Image trop lourde : choisis un fichier de moins de 10 Mo.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Impossible de lire cette image. Essaie un autre fichier.");
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Ton navigateur ne peut pas préparer cette image.");
  // Fond blanc : un logo PNG transparent reste lisible une fois enregistré.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.88));
  if (blob && blob.type === "image/webp") return blob;
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!jpeg) throw new Error("Impossible de préparer cette image.");
  return jpeg;
}
