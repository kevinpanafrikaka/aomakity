import { forwardRef, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ImageIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useNow } from "../lib/countdown";
import { deadlineMs, draftProgress, tenderImageUrl, tenderState, type IssuerTender, type TenderState } from "../lib/issuer";

// Pièces communes de l'espace émetteur (28/12/2026) : un tableau de bord, pas un fil.
export const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-lime px-5 py-2.5 text-[15px] font-bold text-[#16211a] transition hover:bg-lime-2 disabled:cursor-not-allowed disabled:opacity-60";
export const BTN_LIGHT =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-white px-5 py-2.5 text-[15px] font-bold text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";
export const BTN_SMALL =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-white px-3.5 text-sm font-bold text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";
export const CARD = "rounded-xl border border-line bg-white";
export const FIELD =
  "min-h-12 w-full rounded-lg border border-[#cfd8c8] bg-white px-3.5 py-2.5 text-[15px] text-ink placeholder:text-ink-soft dark:border-line";

const STATE_CLASS: Record<TenderState, string> = {
  Brouillon: "bg-[#eceff0] text-[#4a555c]",
  "En cours": "bg-[#e6f2d8] text-[#3f6419]",
  "À évaluer": "bg-[#fdeecb] text-[#7a5200]",
  Attribué: "bg-[#e3ebf7] text-[#2c4d80]",
  Annulé: "bg-[#fbe5df] text-[#96351a]",
};

export function StatePill({ state }: { state: TenderState }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${STATE_CLASS[state]}`}>{state}</span>;
}

const DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const formatDeadline = (deadline: string) => DATE.format(deadlineMs(deadline));

export const tenderHref = (tender: IssuerTender) => `/app/emetteur/${tender.status === "draft" ? "publier" : "publications"}/${tender.id}`;

export function Picture({ src, className = "" }: { src: string | null; className?: string }) {
  if (src) return <img src={src} alt="" className={`aspect-[16/9] w-full bg-surface object-cover ${className}`} />;
  return (
    <span className={`flex aspect-[16/9] w-full items-center justify-center bg-surface ${className}`}>
      <ImageIcon className="h-8 w-8 text-ink-soft opacity-50" aria-hidden="true" />
    </span>
  );
}

// Minuteur d'un AO en cours (demande de Kevin, 29/12/2026) : il descend à la seconde jusqu'à la date limite, heure de Conakry.
function DeadlineTimer({ deadline }: { deadline: string }) {
  const left = Math.max(0, Math.floor((deadlineMs(deadline) - useNow(1000)) / 1000));
  const soon = left < 2 * 86_400;
  const parts: [number, string][] = [
    [Math.floor(left / 86_400), "jour"],
    [Math.floor((left % 86_400) / 3600), "heure"],
    [Math.floor((left % 3600) / 60), "min"],
    [left % 60, "sec"],
  ];
  return (
    <span className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
      {parts.map(([value, unit]) => (
        <span key={unit} className={`rounded-lg py-1.5 text-center ${soon ? "bg-[#fbe5df] text-[#96351a]" : "bg-surface text-ink"}`}>
          <span className="block text-lg font-bold leading-tight tabular-nums">{String(value).padStart(2, "0")}</span>
          <span className={`block text-xs ${soon ? "" : "text-ink-soft"}`}>{unit.length > 3 && value > 1 ? `${unit}s` : unit}</span>
        </span>
      ))}
    </span>
  );
}

const DRAFT_STEPS = [
  { n: 1, label: "Avis" },
  { n: 2, label: "Dossier" },
  { n: 3, label: "Publication" },
] as const;

// Bas de carte d'un brouillon : les trois étapes du formulaire, cochées une à une, puis le bouton qui ouvre la bonne étape.
function DraftSteps({ tender }: { tender: IssuerTender }) {
  const { done, next } = draftProgress(tender);
  const ready = tender.missing.length === 0;
  return (
    <span className="mt-auto block pt-4">
      <span className="grid grid-cols-3 gap-1.5">
        {DRAFT_STEPS.map(({ n, label }) => (
          <span key={n} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${done[n] ? "bg-lime" : "bg-line"}`} />
            <span className={`mt-1.5 flex items-center gap-1 whitespace-nowrap text-[13px] ${done[n] ? "font-semibold text-lime-deep" : n === next ? "font-bold text-ink" : "text-ink-soft"}`}>
              {done[n] && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />}
              {label}
              <span className="sr-only">{done[n] ? " : terminé" : " : à compléter"}</span>
            </span>
          </span>
        ))}
      </span>
      <span className={`${BTN} mt-4 w-full`}>
        {ready ? "Relire et publier" : "Continuer"} <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </span>
  );
}

export function TenderCards({ tenders }: { tenders: IssuerTender[] }) {
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {tenders.map((tender) => {
        const state = tenderState(tender);
        return (
          <li key={tender.id}>
            <Link to={tenderHref(tender)} state={state === "Brouillon" ? { step: draftProgress(tender).next } : undefined} className={`${CARD} flex h-full flex-col overflow-hidden transition hover:border-lime`}>
              <span className="relative block">
                <Picture src={tenderImageUrl(tender)} />
                <span className="absolute left-3 top-3">
                  <StatePill state={state} />
                </span>
              </span>
              <span className="flex flex-1 flex-col p-4">
                <span className="line-clamp-2 text-base font-bold leading-snug text-ink">{tender.title}</span>
                {state === "Brouillon" ? (
                  <DraftSteps tender={tender} />
                ) : (
                  <span className="mt-auto block pt-3">
                    <span className="flex items-center gap-1.5 text-sm text-ink-soft">
                      <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {tender.deadlineAt ? formatDeadline(tender.deadlineAt) : "Sans date limite"}
                    </span>
                    {state === "En cours" && tender.deadlineAt && <DeadlineTimer deadline={tender.deadlineAt} />}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
      {children}
    </p>
  );
}

// État vide ou message seul dans la page : centré, une phrase au plus.
export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className={`${CARD} flex flex-col items-center px-6 py-12 text-center`}>
      <h2 className="font-head text-[22px] font-bold text-ink">{title}</h2>
      {text && <p className="mt-2 max-w-md text-[15px] text-ink-soft">{text}</p>}
      {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

// En-tête d'un AO (28/12/2026, demande de Kevin, d'après l'en-tête de son app Station IA) : bouton retour rond, titre,
// statut, puis les sections dans une pilule (numéro cerclé, section ouverte remplie de vert, compteur, traits entre).
// Sert au formulaire « Publier un AO » (étapes) et à la page d'un AO publié (L'avis, Candidatures).
// Téléphone : titre sur sa ligne, pilule dessous où seule la section ouverte montre son nom (sinon les noms sont coupés) ; grand écran : tout sur une ligne.
export interface HeaderSection<K> {
  key: K;
  label: string;
  count?: number; // badge à côté du nom, masqué à 0 ou absent
}

function TenderHeaderInner<K extends string | number>(
  {
    title,
    state,
    backTo,
    sections,
    current,
    done,
    disabled = false,
    onSelect,
  }: {
    title: string;
    state?: TenderState; // absent dans le formulaire (demande de Kevin) : un AO en cours d'écriture est toujours un brouillon
    backTo: string;
    sections: HeaderSection<K>[];
    current: K;
    done?: (key: K) => boolean; // étapes déjà franchies du formulaire : coche à la place du numéro
    disabled?: boolean;
    onSelect: (key: K) => void;
  },
  ref: React.ForwardedRef<HTMLElement>
) {
  const navigate = useNavigate();
  return (
    <header ref={ref} className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Retour au suivi des AO"
          onClick={() => navigate(backTo)}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink transition hover:bg-surface"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <h2 className="min-w-0 line-clamp-2 font-head text-[20px] font-bold leading-tight text-ink sm:text-[24px]" title={title}>
          {title}
        </h2>
        {state && (
          <span className="shrink-0">
            <StatePill state={state} />
          </span>
        )}
      </div>

      <nav aria-label="Sections" className="shrink-0">
        <ol className="flex items-center rounded-full border border-line bg-white px-2 py-1.5 sm:px-3">
          {sections.map(({ key, label, count }, index) => {
            const active = key === current;
            const passed = !active && (done?.(key) ?? false);
            return (
              <li key={String(key)} className={`flex items-center xl:flex-none ${index > 0 ? "flex-1" : ""}`}>
                {index > 0 && <span aria-hidden="true" className="mx-1 h-px min-w-3 flex-1 bg-line sm:mx-2 xl:w-6 xl:flex-none" />}
                <button
                  type="button"
                  disabled={disabled || active}
                  aria-current={active ? "step" : undefined}
                  aria-label={count ? `${label} (${count})` : label}
                  onClick={() => onSelect(key)}
                  className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-1.5 text-sm font-bold sm:gap-2 sm:px-2 sm:text-[15px] ${active ? "text-ink" : "cursor-pointer text-ink-soft hover:text-ink"}`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] ${
                      active ? "bg-lime text-[#16211a]" : passed ? "border-2 border-lime text-lime-deep" : "border-2 border-line text-ink-soft"
                    }`}
                  >
                    {passed ? <Check className="h-4 w-4" /> : index + 1}
                  </span>
                  <span className={active ? "whitespace-nowrap" : "hidden whitespace-nowrap sm:inline"}>{label}</span>
                  {count !== undefined && count > 0 && (
                    <span className={`shrink-0 ${active ? "" : "hidden sm:inline"} rounded-full px-2 py-0.5 text-xs ${active ? "bg-lime/20 text-lime-deep" : "bg-surface text-ink-soft"}`}>{count}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </header>
  );
}

export const TenderHeader = forwardRef(TenderHeaderInner) as <K extends string | number>(
  props: Parameters<typeof TenderHeaderInner<K>>[0] & { ref?: React.Ref<HTMLElement> }
) => ReturnType<typeof TenderHeaderInner>;
