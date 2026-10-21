import { useRef, useState, type ReactNode } from "react";
import { Camera, Trash2 } from "lucide-react";
import { LoaderCircle } from "./icons/ControlIcons";
import { IMAGE_ACCEPT, prepareSquareImage } from "../lib/image";
import { deleteProfileImage, uploadProfileImage } from "../lib/api";

// Photo de profil ou logo d'entreprise : aperçu rond, choisir / changer / supprimer.
export default function ImageUploader({
  target,
  label,
  hint,
  initial,
  url,
  onChange,
  inline = false,
}: {
  target: "avatar" | "logo";
  label: string;
  hint: string;
  initial: ReactNode; // lettre ou icône affichée quand il n'y a pas d'image
  url: string | null;
  onChange: (url: string | null) => void;
  inline?: boolean; // dans un formulaire (sans cadre ni titre de section) : aperçu carré arrondi, adapté à un logo
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const image = await prepareSquareImage(file);
      onChange(await uploadProfileImage(target, image));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer cette image. Réessaie.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleDelete() {
    setBusy(true);
    setError(null);
    try {
      await deleteProfileImage(target);
      onChange(null);
    } catch {
      setError("Impossible de supprimer l'image. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  if (inline) {
    return (
      <div>
        <p className="text-sm font-semibold text-ink">
          {label}
          <span className="font-normal text-ink-soft"> (facultatif)</span>
        </p>
        <div className="mt-1.5 flex items-center gap-4 rounded-md border border-line bg-white p-3">
          <span className="relative inline-flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface text-ink-soft">
            {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial}
            {busy && (
              <span className="absolute inset-0 flex items-center justify-center bg-white/70">
                <LoaderCircle className="h-5 w-5 animate-spin text-ink" aria-label="Envoi en cours" />
              </span>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} aria-label={label} />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {url ? "Changer le logo" : "Ajouter le logo"}
              </button>
              {url && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:text-red-700 disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" /> Supprimer
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-soft">{hint}</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5">
      <h2 className="font-head text-lg font-bold text-ink">{label}</h2>
      <p className="mt-1 text-sm text-ink-soft">{hint}</p>
      <div className="mt-4 flex items-center gap-4">
        <span className="relative inline-flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-darker text-3xl font-bold text-white">
          {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-white/70">
              <LoaderCircle className="h-6 w-6 animate-spin text-ink" aria-label="Envoi en cours" />
            </span>
          )}
        </span>
        <div className="flex flex-col items-start gap-2">
          <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} aria-label={label} />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {url ? "Changer l'image" : "Choisir une image"}
          </button>
          {url && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded px-2 text-sm font-semibold text-ink-soft hover:text-red-700 disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Supprimer
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
