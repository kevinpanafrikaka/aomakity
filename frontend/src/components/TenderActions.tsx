import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MIN_COUNT_DISPLAY, recordEvent, rememberNext, toggleSave, type TenderStats } from "../lib/api";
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

export function SaveButton({ tenderId, saved, onChange, bar = false }: { tenderId: string; saved: boolean; onChange: (saved: boolean) => void; bar?: boolean }) {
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
        bar ? "flex-1 justify-center rounded-md hover:bg-[#f0f3ee]" : "rounded-md px-2 hover:text-lime"
      } ${saved ? "text-lime" : "text-ink-soft"}`}
    >
      <SavesIcon className="h-5 w-5" />
      {saved ? "Enregistré" : "Enregistrer"}
    </button>
  );
}

export function ShareButton({ tenderId, title, bar = false }: { tenderId: string; title: string; bar?: boolean }) {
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
        bar ? "flex-1 justify-center rounded-md hover:bg-[#f0f3ee]" : "rounded-md px-2 hover:text-lime"
      }`}
    >
      <SharesIcon className="h-5 w-5" />
      {copied ? "Lien copié" : "Partager"}
    </button>
  );
}
