import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Building2, LoaderCircle, Upload } from "lucide-react";
import { cropArea, cropTenderImage, logoTenderImage, openTenderImage } from "../lib/tenderImage";
import { BTN, BTN_LIGHT, ErrorNote, Picture } from "./ui";

// Image de l'avis : photo de l'émetteur (recadrée en 16:9) ou logo de son entreprise.
export default function ImageField({ src, logoUrl, onImage }: { src: string | null; logoUrl: string | null; onImage: (image: Blob) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ bitmap: ImageBitmap; url: string } | null>(null);
  const [position, setPosition] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (!photo) return;
      photo.bitmap.close();
      URL.revokeObjectURL(photo.url);
    },
    [photo],
  );

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de préparer cette image.");
    } finally {
      setBusy(false);
    }
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // rechoisir le même fichier relance le contrôle
    if (!file) return;
    void run(async () => {
      const bitmap = await openTenderImage(file);
      if (!cropArea(bitmap.width, bitmap.height, 0.5).free) {
        onImage(await cropTenderImage(bitmap, 0.5));
        bitmap.close();
        return;
      }
      setPosition(0.5);
      setPhoto({ bitmap, url: URL.createObjectURL(file) });
    });
  }

  if (photo) {
    const area = cropArea(photo.bitmap.width, photo.bitmap.height, position);
    return (
      <div className="mt-1.5 rounded-lg border border-line p-3">
        <img
          src={photo.url}
          alt="Aperçu du cadrage"
          style={{ objectPosition: area.horizontal ? `${position * 100}% 50%` : `50% ${position * 100}%` }}
          className="aspect-[16/9] w-full rounded-md object-cover"
        />
        <label className="mt-3 block text-sm font-bold text-ink">
          Cadrage
          <input type="range" min={0} max={1} step={0.01} value={position} onChange={(e) => setPosition(Number(e.target.value))} className="mt-1 h-8 w-full cursor-pointer accent-lime" />
        </label>
        <div className="mt-2 flex justify-end gap-3">
          <button type="button" className={BTN_LIGHT} onClick={() => setPhoto(null)}>
            Annuler
          </button>
          <button
            type="button"
            disabled={busy}
            className={BTN}
            onClick={() =>
              run(async () => {
                onImage(await cropTenderImage(photo.bitmap, position));
                setPhoto(null);
              })
            }
          >
            Utiliser
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-1.5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Picture src={src} className="rounded-lg sm:!w-52 sm:shrink-0" />
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2.5">
            <button type="button" disabled={busy} className={BTN_LIGHT} onClick={() => input.current?.click()}>
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />} {src ? "Changer" : "Choisir une image"}
            </button>
            {logoUrl && (
              <button type="button" disabled={busy} className={BTN_LIGHT} onClick={() => run(async () => onImage(await logoTenderImage(logoUrl)))}>
                <Building2 className="h-4 w-4" aria-hidden="true" /> Mettre mon logo
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-ink-soft">JPG, PNG ou WebP, 1 280 × 720 pixels au moins, 5 Mo max.</p>
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" aria-label="Image de l'appel d'offres" />
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  );
}
