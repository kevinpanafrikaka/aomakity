import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Building2, ImagePlus, LoaderCircle } from "lucide-react";
import { cropArea, cropTenderImage, logoTenderImage, openTenderImage } from "../lib/tenderImage";
import { BTN, BTN_LIGHT, BTN_SMALL, ErrorNote, Picture } from "./ui";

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
      <div>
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
    <div>
      {src ? (
        <Picture src={src} className="rounded-lg" />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex aspect-[16/9] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-[#a9b8a0] bg-surface px-4 text-[15px] font-bold text-lime-deep transition hover:border-lime dark:border-line"
        >
          {busy ? <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-6 w-6" aria-hidden="true" />}
          Choisir une image
          <span className="text-center text-xs font-normal text-ink-soft">1 280 × 720 pixels au moins, 5 Mo max.</span>
        </button>
      )}
      {(src || logoUrl) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {src && (
            <button type="button" disabled={busy} className={BTN_SMALL} onClick={() => input.current?.click()}>
              Changer
            </button>
          )}
          {logoUrl && (
            <button type="button" disabled={busy} className={BTN_SMALL} onClick={() => run(async () => onImage(await logoTenderImage(logoUrl)))}>
              <Building2 className="h-4 w-4" aria-hidden="true" /> Mettre mon logo
            </button>
          )}
        </div>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="hidden" aria-label="Image de l'appel d'offres" />
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  );
}
