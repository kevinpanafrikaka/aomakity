import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { MIN_COUNT_DISPLAY, recordEvent, rememberNext, tenderPdfUrl, toggleSave, type TenderStats } from "../lib/api";
import { DownloadsIcon, SavesIcon, SharesIcon, ViewsIcon } from "./icons/InteractionIcons";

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
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold ${
        bar ? "min-h-[3.75rem] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md px-0.5 text-[12px] hover:bg-[#f0f3ee] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm" : "rounded-md px-2 hover:text-lime"
      } ${saved ? "text-lime" : "text-ink-soft"}`}
    >
      <SavesIcon className="h-5 w-5 shrink-0" />
      {saved ? "Enregistré" : "Enregistrer"}
      <Count value={count} label="enregistrements" />
    </button>
  );
}

export function ShareButton({ tenderId, title, bar = false, count }: { tenderId: string; title: string; bar?: boolean; count?: number }) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    const url = `${window.location.origin}/ao/${encodeURIComponent(tenderId)}`;
    const text = `${title}\n${url}`;
    recordEvent(tenderId, "share");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: title, url });
        return;
      } catch {
        return; // partage annulé
      }
    }
    // Repli : WhatsApp, le canal le plus utilisé ici ; sinon copie du lien.
    const opened = window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    if (!opened) {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // rien de plus à tenter
      }
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink-soft ${
        bar ? "min-h-[3.75rem] min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md px-0.5 text-[12px] hover:bg-[#f0f3ee] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm" : "rounded-md px-2 hover:text-lime"
      }`}
    >
      <SharesIcon className="h-5 w-5 shrink-0" />
      {copied ? "Lien copié" : "Partager"}
      <Count value={count} label="partages" />
    </button>
  );
}

// Petit compteur à côté d'un bouton : affiché à partir de MIN_COUNT_DISPLAY (2), comme les autres.
export function Count({ value, label }: { value?: number; label: string }) {
  if (!value || value < MIN_COUNT_DISPLAY) return null;
  return (
    <span className="text-xs font-bold tabular-nums text-ink-soft/80" title={`${value} ${label}`}>
      {value}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

const BAR_BUTTON = "inline-flex min-h-[3.75rem] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[12px] font-semibold text-ink-soft hover:bg-[#f0f3ee] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm";

export function DownloadButton({ tenderId, count }: { tenderId: string; count?: number }) {
  return (
    <a
      href={tenderPdfUrl(tenderId)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => recordEvent(tenderId, "download")}
      className={BAR_BUTTON}
    >
      <DownloadsIcon className="h-5 w-5 shrink-0" />
      <span className="sm:hidden">PDF</span>
      <span className="hidden sm:inline">Télécharger</span>
      <Count value={count} label="téléchargements" />
    </a>
  );
}

export function OpenButton({ tenderId, url, count }: { tenderId: string; url: string; count?: number }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => recordEvent(tenderId, "open")} className={BAR_BUTTON}>
      <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="sm:hidden">Annonce</span>
      <span className="hidden sm:inline">Voir l'annonce</span>
      <Count value={count} label="ouvertures de l'annonce" />
    </a>
  );
}

// Vues : pas un bouton, mais rangée avec les actions pour que tous les compteurs se lisent au même endroit.
export function ViewsStat({ count }: { count?: number }) {
  if (!count || count < MIN_COUNT_DISPLAY) return null;
  return (
    <span
      className="inline-flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[12px] font-semibold text-ink-soft/80 sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm"
      title={`${count} vues`}
    >
      <ViewsIcon className="h-5 w-5 shrink-0" />
      <span className="tabular-nums">
        {count}
        <span className="ml-1">vues</span>
      </span>
    </span>
  );
}
