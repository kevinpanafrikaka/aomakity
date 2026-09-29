import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
}

// Menu déroulant maison : la liste native d'un <select> ne se stylise pas. Sur ordinateur, une liste flottante sous le
// bouton ; sur mobile, une feuille qui monte du bas de l'écran (gros boutons faciles à toucher). Clavier : flèches,
// Début/Fin, Entrée, Échap ; clic à l'extérieur pour fermer.
export default function Dropdown({
  label,
  placeholder,
  value,
  options,
  onChange,
  clearLabel,
  variant = "field",
  align = "left",
}: {
  label: string; // nom accessible et titre de la feuille mobile
  placeholder: string; // texte du bouton quand rien n'est choisi
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  clearLabel?: string; // ajoute une première ligne qui efface le choix (valeur "")
  variant?: "field" | "plain";
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const items: DropdownOption[] = clearLabel ? [{ value: "", label: clearLabel }, ...options] : options;
  const selected = options.find((o) => o.value === value);
  const hasValue = value !== "" && !!selected;

  function show() {
    setActive(Math.max(0, items.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(next: string) {
    onChange(next);
    setOpen(false);
    root.current?.querySelector("button")?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(items.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      choose((items[active] as DropdownOption).value);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  const trigger =
    variant === "plain"
      ? "h-9 gap-1 rounded-lg px-1 text-[13px] font-bold text-ink hover:bg-[#f0f3ee]"
      : `h-9 w-full gap-2 rounded-lg border px-2.5 text-[13px] font-semibold ${
          hasValue ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft hover:border-lime"
        }`;

  return (
    <div ref={root} className={`relative min-w-0 ${variant === "plain" ? "" : "w-full"}`} onKeyDown={onKeyDown}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        title={hasValue ? selected?.label : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        className={`inline-flex cursor-pointer items-center justify-between focus-visible:outline-2 focus-visible:outline-lime ${trigger}`}
      >
        <span className="truncate">{hasValue ? selected?.label : placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${hasValue && variant === "field" ? "text-white/80" : "text-ink-soft"}`} aria-hidden="true" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" aria-hidden="true" onClick={() => setOpen(false)} />
          <div
            className={`fixed inset-x-0 bottom-0 z-50 max-h-[60vh] overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:absolute sm:inset-auto sm:top-full sm:mt-1.5 sm:max-h-64 ${variant === "plain" ? "sm:w-max sm:min-w-[9rem]" : "sm:w-full"} sm:rounded-xl sm:border sm:border-line sm:shadow-[0_12px_32px_rgba(22,33,26,0.16)] ${
              align === "right" ? "sm:right-0" : "sm:left-0"
            }`}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2 sm:hidden">
              <span className="font-head text-base font-bold text-ink">{label}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-[#f0f3ee]">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="max-h-[calc(60vh-56px)] overflow-y-auto p-1 sm:max-h-64">
              {items.map((option, index) => {
                const isSelected = option.value === value;
                return (
                  <li
                    key={option.value || "__all"}
                    id={`${id}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(option.value)}
                    className={`flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1 text-sm leading-tight sm:min-h-8 sm:text-[13px] ${
                      index === active ? "bg-[#f0f3ee]" : ""
                    } ${isSelected ? "font-bold text-ink" : option.value === "" ? "font-semibold text-ink-soft" : "font-medium text-ink"}`}
                  >
                    <span>{option.label}</span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-lime" aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
