import { useEffect, useState } from "react";
import { Images } from "lucide-react";
import { X } from "./icons/ControlIcons";
import { API_URL } from "../lib/api";

const imageUrl = (tenderId: string, page: number) => `${API_URL}/api/tenders/${encodeURIComponent(tenderId)}/images/${page}`;

// Pages de l'annonce quand la source la publie en images (224 Business) : aperçu de la première page sur la carte,
// puis visionneuse plein écran avec toutes les pages, à faire défiler.
export default function ImageGallery({ tenderId, count, title }: { tenderId: string; count: number; title: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Voir les ${count} page${count > 1 ? "s" : ""} de l'annonce`}
        className="relative mt-3 block w-full cursor-zoom-in overflow-hidden rounded-lg border border-line bg-surface"
      >
        <img src={imageUrl(tenderId, 1)} alt={`Première page de l'annonce : ${title}`} loading="lazy" className="h-60 w-full object-cover object-top sm:h-72" />
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white">
          <Images className="h-3.5 w-3.5" aria-hidden="true" />
          {count} page{count > 1 ? "s" : ""}
        </span>
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 overflow-y-auto bg-black/85" onClick={() => setOpen(false)}>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fermer"
            className="fixed right-3 top-3 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="mx-auto max-w-3xl space-y-3 px-3 py-16" onClick={(event) => event.stopPropagation()}>
            {Array.from({ length: count }, (_, i) => (
              <img key={i} src={imageUrl(tenderId, i + 1)} alt={`Page ${i + 1} sur ${count}`} loading={i === 0 ? "eager" : "lazy"} className="w-full rounded bg-white" />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
