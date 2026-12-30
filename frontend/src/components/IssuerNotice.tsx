import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FileText, ListChecks, Sparkles } from "lucide-react";
import { PRIORITY_LABELS, type Criteria } from "../lib/issuer";

// Contenu propre à un appel d'offres publié sur AOMakity, commun à la carte du fil (TenderItem.tsx) et à l'aperçu de
// l'émetteur (emetteur/TenderPreview.tsx) : une seule version, donc l'aperçu ne peut pas mentir. Ordre décidé par Kevin le
// 28/12/2026 : fermé, 3 lignes ; ouvert, la description entière, les pièces, les exigences, puis le résumé de l'IA à part.
export interface NoticeDoc {
  label: string;
  required: boolean;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="font-sans! text-sm font-bold text-ink">{title}</h4>
      <div className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function Lines({ items, optional }: { items: NoticeDoc[]; optional: string }) {
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words">{item.label}</span>
          {!item.required && <span className="shrink-0 text-[13px]">{optional}</span>}
        </li>
      ))}
    </ul>
  );
}

const MORE = "cursor-pointer text-[15px] font-bold leading-relaxed text-ink hover:text-lime";

export function NoticeText({
  intro,
  docs,
  criteria,
  ai,
  open,
  onToggle,
}: {
  intro: string;
  docs: NoticeDoc[];
  criteria: Criteria;
  ai: ReactNode; // résumé du document par l'IA, null s'il n'y en a pas
  open: boolean;
  onToggle: (open: boolean) => void;
}) {
  const [overflowing, setOverflowing] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const { items, priority } = criteria;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [intro, open]);

  const more = overflowing || docs.length > 0 || items.length > 0 || Boolean(ai);

  return (
    <>
      {intro && (
        <div className="relative mt-3">
          <p ref={ref} className={`whitespace-pre-line break-words text-[15px] leading-relaxed text-ink-soft ${open ? "" : "line-clamp-3"}`}>{intro}</p>
          {!open && overflowing && (
            <button type="button" onClick={() => onToggle(true)} aria-expanded={false} className={`${MORE} absolute bottom-0 right-0 bg-gradient-to-l from-white from-75% to-transparent pl-10`}>
              … Voir plus
            </button>
          )}
        </div>
      )}
      {!open && !overflowing && more && (
        <button type="button" onClick={() => onToggle(true)} aria-expanded={false} className={`${MORE} mt-1`}>
          Voir plus
        </button>
      )}
      {open && (
        <div className="mt-4 space-y-4">
          {docs.length > 0 && (
            <Section title="Pièces à fournir">
              <Lines items={docs} optional="Facultative" />
            </Section>
          )}
          {items.length > 0 && (
            <Section title="Exigences">
              <Lines items={items} optional="Un plus" />
              {priority && (
                <p className="mt-2">
                  Ce qui compte le plus : <b className="text-ink">{priority === "equilibre" ? "le prix et la qualité" : PRIORITY_LABELS[priority].toLowerCase()}</b>
                </p>
              )}
            </Section>
          )}
          {ai && (
            <div className="rounded-lg bg-surface p-3.5">
              <h4 className="font-sans! flex items-center gap-1.5 text-sm font-bold text-ink">
                <Sparkles className="h-4 w-4 shrink-0 text-lime" aria-hidden="true" /> Résumé du document par l'IA
              </h4>
              {ai}
            </div>
          )}
          <button type="button" onClick={() => onToggle(false)} aria-expanded className={MORE}>
            Voir moins
          </button>
        </div>
      )}
    </>
  );
}

// « 5 pièces à fournir · 4 exigences », sous les repères de la carte fermée.
export function NoticeFacts({ docs, criteria }: { docs: NoticeDoc[]; criteria: Criteria }) {
  const facts = [
    { icon: FileText, count: docs.length, one: "pièce à fournir", many: "pièces à fournir" },
    { icon: ListChecks, count: criteria.items.length, one: "exigence", many: "exigences" },
  ].filter((fact) => fact.count > 0);
  if (facts.length === 0) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-soft">
      {facts.map(({ icon: Icon, count, one, many }) => (
        <li key={one} className="inline-flex items-center gap-1.5">
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {count} {count > 1 ? many : one}
        </li>
      ))}
    </ul>
  );
}
