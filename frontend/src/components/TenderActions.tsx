import { useCallback, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { MIN_COUNT_DISPLAY, recordEvent, rememberNext, tenderImagesPdfUrl, tenderPdfUrl, toggleSave, type TenderStats } from "../lib/api";
import ShareSheet from "./ShareSheet";
import { DownloadsIcon, SavesIcon, SharesIcon, ViewsIcon } from "./icons/InteractionIcons";
import { ExternalLinkIcon } from "./icons/NavIcons";

// Compteurs d'interaction : affichés seulement à partir de MIN_COUNT_DISPLAY (2).
export function StatsRow({ stats }: { stats: TenderStats }) {
  const items = [
    { Icon: ViewsIcon, count: stats.views, label: "vues" },
    { Icon: DownloadsIcon, count: stats.downloads, label: "téléchargements" },
    { Icon: SavesIcon, count: stats.saves, label: "enregistrements" },
    { Icon: SharesIcon, count: stats.shares, label: "partages" },
  ].filter((item) => item.count >= MIN_COUNT_DISPLAY);
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-soft">
      {items.map(({ Icon, count, label }) => (
        <li key={label} className="inline-flex items-center gap-1.5" title={`${count} ${label}`}>
          <Icon className="h-4 w-4" />
          <span>{count}</span>
          <span className="sr-only">{label}</span>
        </li>
      ))}
    </ul>
  );
}

export function SaveButton({ tenderId, saved, onChange, bar = false, count }: { tenderId: string; saved: boolean; onChange: (saved: boolean) => void; bar?: boolean; count?: number }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [twinkles, setTwinkles] = useState(0); // l'étoile scintille à chaque enregistrement (pas au retrait)

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleSave(tenderId);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      if (result) setTwinkles((n) => n + 1);
      onChange(result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={count === undefined ? undefined : `${saved ? "Retirer des enregistrés" : "Enregistrer"}${count >= MIN_COUNT_DISPLAY ? `, ${count} enregistrements` : ""}`}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold ${
        bar ? "min-h-[3.75rem] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md px-0.5 text-[12px] hover:bg-surface sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm" : "rounded-md px-2 hover:text-lime"
      } ${saved ? "text-lime" : "text-ink-soft"}`}
    >
      <span key={twinkles} data-anim="twinkle" className={`inline-flex shrink-0 ${twinkles > 0 ? "nav-ic-play" : ""}`}>
        <SavesIcon className="h-5 w-5 shrink-0" />
      </span>
      {count === undefined ? (saved ? "Enregistré" : "Enregistrer") : <CountLabel count={count} plural="Favoris" />}
    </button>
  );
}

export function ShareButton({ tenderId, title, bar = false, count, done = false }: { tenderId: string; title: string; bar?: boolean; count?: number; done?: boolean }) {
  const [open, setOpen] = useState(false);
  const [sharedNow, setSharedNow] = useState(false);
  const isDone = done || sharedNow;
  const close = useCallback(() => setOpen(false), []);
  const url = `${window.location.origin}/ao/${encodeURIComponent(tenderId)}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count === undefined ? undefined : `Partager${count >= MIN_COUNT_DISPLAY ? `, ${count} partages` : ""}`}
        className={`group relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold ${isDone ? DONE_CLASS : "text-ink-soft"} ${
          bar ? "min-h-[3.75rem] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md px-0.5 text-[12px] hover:bg-surface sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm" : "rounded-md px-2 hover:text-lime"
        }`}
      >
        <DoneNote done={isDone} text="Déjà partagé">
          <SharesIcon className="h-5 w-5 shrink-0" />
          {count === undefined ? "Partager" : <CountLabel count={count} plural="Partages" />}
        </DoneNote>
      </button>
      <ShareSheet open={open} onClose={close} url={url} title={title} tenderId={tenderId} onShared={() => { setSharedNow(true); recordEvent(tenderId, "share"); }} />
    </>
  );
}

// Action déjà faite par la personne : icône et texte en vert, bulle « Déjà … » au survol ou au focus.
const DONE_CLASS = "text-lime";

function DoneBubble({ text }: { text: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-darker px-2 py-1 text-xs font-semibold text-white shadow-lg ring-1 ring-white/20 group-hover:block group-focus-visible:block sm:group-hover:block"
    >
      {text}
    </span>
  );
}

function DoneNote({ done, text, children }: { done: boolean; text: string; children: ReactNode }) {
  return (
    <>
      {children}
      {done && (
        <>
          <DoneBubble text={text} />
          <span className="sr-only">{`, ${text.toLowerCase()}`}</span>
        </>
      )}
    </>
  );
}

// Libellé d'une interaction : son nom au pluriel tant qu'il y en a 0 ou 1, puis le nombre à partir de MIN_COUNT_DISPLAY (2).
function CountLabel({ count, plural }: { count: number; plural: string }) {
  return <span className="max-w-full truncate tabular-nums">{count >= MIN_COUNT_DISPLAY ? count : plural}</span>;
}

const BAR_BUTTON = "group relative inline-flex min-h-[3.75rem] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[12px] font-semibold hover:bg-surface sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm";

export function DownloadButton({ tenderId, count, images = false, done = false }: { tenderId: string; count?: number; images?: boolean; done?: boolean }) {
  const [doneNow, setDoneNow] = useState(false);
  const isDone = done || doneNow;
  return (
    <a
      href={images ? tenderImagesPdfUrl(tenderId) : tenderPdfUrl(tenderId)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => { setDoneNow(true); recordEvent(tenderId, "download"); }}
      aria-label={`Télécharger le PDF${(count ?? 0) >= MIN_COUNT_DISPLAY ? `, ${count} téléchargements` : ""}${isDone ? ", déjà téléchargé" : ""}`}
      className={`${BAR_BUTTON} ${isDone ? DONE_CLASS : "text-ink-soft"}`}
    >
      <DoneNote done={isDone} text="Déjà téléchargé">
        <DownloadsIcon className="h-5 w-5 shrink-0" />
        <CountLabel count={count ?? 0} plural="PDF" />
      </DoneNote>
    </a>
  );
}

export function OpenButton({ tenderId, url, count, done = false }: { tenderId: string; url: string; count?: number; done?: boolean }) {
  const [doneNow, setDoneNow] = useState(false);
  const isDone = done || doneNow;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => { setDoneNow(true); recordEvent(tenderId, "open"); }}
      aria-label={`Voir l'annonce${(count ?? 0) >= MIN_COUNT_DISPLAY ? `, ${count} ouvertures` : ""}${isDone ? ", déjà ouverte" : ""}`}
      className={`${BAR_BUTTON} ${isDone ? DONE_CLASS : "text-ink-soft"}`}
    >
      <DoneNote done={isDone} text="Déjà ouverte">
        <ExternalLinkIcon className="h-5 w-5 shrink-0" />
        <CountLabel count={count ?? 0} plural="Clics" />
      </DoneNote>
    </a>
  );
}

// Vues : pas un bouton, mais rangée avec les actions pour que tous les compteurs se lisent au même endroit.
export function ViewsStat({ count }: { count: number }) {
  return (
    <span
      className="inline-flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[12px] font-semibold text-ink-soft/80 sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm"
      title={`${count} vue${count > 1 ? "s" : ""}`}
    >
      <ViewsIcon className="h-5 w-5 shrink-0" />
      <CountLabel count={count} plural="Vues" />
    </span>
  );
}
