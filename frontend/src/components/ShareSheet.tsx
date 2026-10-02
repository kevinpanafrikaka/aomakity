import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Mail, MessageCircle, X } from "lucide-react";

// Fenêtre de partage (02/10/2026, demande de Kevin) : remplace le menu du système et la copie silencieuse par une carte
// qui s'ouvre dans l'application, avec trois façons de partager : copier le lien, WhatsApp, e-mail.
export default function ShareSheet({ open, onClose, url, title, text, onShared }: { open: boolean; onClose: () => void; url: string; title: string; text?: string; onShared?: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const message = `${text ?? title}\n${url}`;
  const optionClass = "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 text-left text-[15px] font-semibold text-ink hover:border-lime";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const area = document.createElement("textarea");
      area.value = url;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {
        // rien de plus à tenter
      }
      area.remove();
    }
    setCopied(true);
    onShared?.();
    setTimeout(() => onClose(), 900);
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Partager" className="w-full max-w-md rounded-t-2xl bg-[#f7f9f5] p-5 shadow-xl sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-head text-xl font-bold text-ink">Partager</h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-2 -mt-1 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-4 space-y-2">
          <button type="button" onClick={() => void copy()} className={optionClass}>
            {copied ? <Check className="h-5 w-5 text-[#4f7a22]" aria-hidden="true" /> : <Copy className="h-5 w-5 text-[#4f7a22]" aria-hidden="true" />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => { onShared?.(); onClose(); }} className={optionClass}>
            <MessageCircle className="h-5 w-5 text-[#4f7a22]" aria-hidden="true" />
            WhatsApp
          </a>
          <a href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`} onClick={() => { onShared?.(); onClose(); }} className={optionClass}>
            <Mail className="h-5 w-5 text-[#4f7a22]" aria-hidden="true" />
            E-mail
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
