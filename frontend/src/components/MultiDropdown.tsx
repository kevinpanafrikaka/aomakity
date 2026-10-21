import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, X } from "./icons/ControlIcons";

export interface MultiOption {
  value: string;
  label: string;
  hint?: string; // phrase d'aide sous le libellé, dans la liste ouverte
}

// Menu déroulant à choix multiples des formulaires de profil (14/10/2026) : un champ d'une ligne, une liste à cocher
// (feuille du bas sur téléphone, liste flottante sur ordinateur) et, sous le champ, les choix faits en petites
// pastilles qu'on retire d'un tap. Variante `compact` (profil, 14/10/2026) : pas de pastilles, les noms sont dans le
// champ sur une ligne tronquée avec leur nombre ; on retire un choix en rouvrant la liste. `allValue` = choix exclusif de type
// « Toute la Guinée » : le cocher efface les autres, qui sont alors grisés.
export default function MultiDropdown({
  label,
  placeholder,
  values,
  options,
  onChange,
  noun,
  chosenWord = "choisis",
  allValue,
  max,
  firstBadge,
  id: fieldId,
  compact = false,
}: {
  label: string;
  placeholder: string;
  values: string[];
  options: MultiOption[];
  onChange: (values: string[]) => void;
  noun: string; // « secteurs » : le champ dit « 3 secteurs choisis »
  chosenWord?: string; // accord du participe : « choisies » pour des régions
  allValue?: string;
  max?: number; // nombre de choix maximum : au-delà, les choix non cochés sont grisés
  firstBadge?: string; // mention ajoutée au premier choix (« principal »)
  id?: string; // identifiant du champ, pour le <label htmlFor> du formulaire
  compact?: boolean; // pas de pastilles sous le champ : les choix sont listés dans le champ, sur une ligne, avec leur nombre
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const allOn = allValue !== undefined && values.includes(allValue);
  const labelOf = (value: string) => options.find((o) => o.value === value)?.label ?? value;
  const chosen = allOn ? [] : values;
  const full = max !== undefined && values.length >= max;
  const summary =
    compact && !allOn && values.length > 0
      ? values.map(labelOf).join(", ")
      : values.length === 0 ? placeholder : allOn || values.length === 1 ? labelOf(values[0] as string) : `${values.length} ${noun} ${chosenWord}`;

  function toggle(value: string) {
    if (allValue !== undefined && value === allValue) return onChange(allOn ? [] : [allValue]);
    if (allOn) return; // les autres choix sont grisés tant que « tout » est coché
    if (full && !values.includes(value)) return; // limite atteinte : on ne peut que retirer
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value]);
  }

  function close() {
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
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key) && event.target === event.currentTarget.querySelector("button")) {
        event.preventDefault();
        setActive(0);
        setOpen(true);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      if ((event.target as HTMLElement).dataset.done) return; // « Terminé » se déclenche seul
      event.preventDefault();
      toggle((options[active] as MultiOption).value);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative min-w-0" onKeyDown={onKeyDown}>
      <button
        type="button"
        id={fieldId}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => {
          setActive(0);
          setOpen((v) => !v);
        }}
        className={`inline-flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-left text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-lime ${
          values.length > 0 ? "border-lime bg-lime/10 text-ink" : "border-line bg-white text-ink-soft hover:border-lime"
        }`}
      >
        <span className={`min-w-0 flex-1 ${compact ? "truncate" : ""}`}>{summary}</span>
        {compact && !allOn && values.length > 1 && (
          <span className="shrink-0 rounded-full bg-lime px-2 text-xs font-bold text-ink" aria-label={`${values.length} ${noun} ${chosenWord}`}>
            {values.length}
          </span>
        )}
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-soft transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {!compact && chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`${noun} ${chosenWord}`}>
          {chosen.map((value, i) => (
            <li key={value}>
              <button
                type="button"
                onClick={() => toggle(value)}
                aria-label={`Retirer ${labelOf(value)}`}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border border-lime bg-lime/10 py-1 pl-3 pr-2 text-xs font-semibold text-ink hover:bg-lime/20"
              >
                {labelOf(value)}
                {i === 0 && firstBadge && chosen.length > 1 && <span className="rounded bg-lime/25 px-1.5 text-[10px] font-bold uppercase tracking-wide text-lime-deep">{firstBadge}</span>}
                <X className="h-3.5 w-3.5 text-ink-soft" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" aria-hidden="true" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:absolute sm:inset-auto sm:top-full sm:mt-1.5 sm:max-h-[30rem] sm:w-full sm:rounded-xl sm:border sm:border-line sm:shadow-[0_12px_32px_rgba(22,33,26,0.16)]">
            <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2 sm:hidden">
              <span className="font-head text-base font-bold text-ink">{label}</span>
              <button type="button" onClick={close} aria-label="Fermer" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul ref={list} id={`${id}-list`} role="listbox" aria-multiselectable="true" aria-label={label} className="min-h-0 flex-1 overflow-y-auto p-1">
              {options.map((option, index) => {
                const on = values.includes(option.value);
                const locked = (allOn && option.value !== allValue) || (full && !on);
                return (
                  <li
                    key={option.value}
                    id={`${id}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={on}
                    aria-disabled={locked}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => !locked && toggle(option.value)}
                    className={`flex min-h-12 items-center gap-3 rounded-md px-3 py-2 text-[15px] leading-tight ${
                      locked ? "cursor-not-allowed opacity-40" : "cursor-pointer"
                    } ${index === active && !locked ? "bg-surface" : ""} ${on ? "font-bold text-ink" : "font-medium text-ink"}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${on ? "border-lime bg-lime" : "border-line bg-white"}`}
                    >
                      {on && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      {option.label}
                      {option.hint && <span className="mt-0.5 block text-xs font-normal text-ink-soft">{option.hint}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="shrink-0 border-t border-line p-2">
              <button
                type="button"
                data-done="1"
                onClick={close}
                className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md bg-lime px-4 text-[15px] font-semibold text-ink hover:bg-[#9ccc65]"
              >
                {values.length > 0 ? `Terminé (${allOn ? "toute la Guinée" : max !== undefined ? `${values.length} sur ${max}` : values.length})` : "Terminé"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
