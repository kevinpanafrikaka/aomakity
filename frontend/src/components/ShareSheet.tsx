import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Link2, Mail, X } from "lucide-react";

// Logo WhatsApp (pictogramme de marque, 24 px, en blanc sur pastille verte).
function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.78h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88zM20.46 3.49A11.8 11.8 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.9 11.9 0 0 0 5.69 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.17-3.49-8.42z" />
    </svg>
  );
}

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
  const tile = "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-line bg-white px-2 py-4 text-center text-[13px] font-semibold leading-tight text-ink transition-transform hover:border-lime active:scale-[0.97]";
  const badge = "flex h-12 w-12 items-center justify-center rounded-full text-white";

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
        <div className="mt-5 grid grid-cols-3 gap-3">
          <button type="button" onClick={() => void copy()} className={tile}>
            <span className={`${badge} ${copied ? "bg-[#4f7a22]" : "bg-ink"}`}>{copied ? <Check className="h-6 w-6" aria-hidden="true" /> : <Link2 className="h-6 w-6" aria-hidden="true" />}</span>
            {copied ? "Copié !" : "Copier le lien"}
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => { onShared?.(); onClose(); }} className={tile}>
            <span className={`${badge} bg-[#25D366]`}>
              <WhatsAppGlyph className="h-7 w-7" />
            </span>
            WhatsApp
          </a>
          <a href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(message)}`} onClick={() => { onShared?.(); onClose(); }} className={tile}>
            <span className={`${badge} bg-[#3b6fd8]`}>
              <Mail className="h-6 w-6" aria-hidden="true" />
            </span>
            E-mail
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
