import { forwardRef, type ReactNode } from "react";
import { Check, ChevronLeft, ImageIcon } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { CardIcon } from "../components/icons/CardIcon";
import Countdown, { TimerPill } from "../components/Countdown";
import { shortDate } from "../lib/dates";
import { deadlineMs, draftStep, tenderImageUrl, tenderState, type IssuerTender, type TenderState } from "../lib/issuer";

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

// Minuteur à droite de la date limite, le même que sur les cartes du fil (demande de Kevin, 29/12/2026). Il ne tourne
// que pour un AO en cours : à l'arrêt sur un brouillon, « Clôturé » même si l'émetteur a fermé avant la date.
function CardTimer({ state, deadline }: { state: TenderState; deadline: string | null }) {
  if (state === "Brouillon") return <TimerPill text="Non lancé" />;
  if (state === "En cours") return <Countdown deadline={deadline} />;
  return state === "Annulé" ? null : <TimerPill text="Clôturé" />;
}

// Sous l'image, deux lignes seulement : le titre, puis la date limite et le minuteur.
export function TenderCards({ tenders }: { tenders: IssuerTender[] }) {
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {tenders.map((tender) => {
        const state = tenderState(tender);
        return (
          <li key={tender.id}>
            <Link to={tenderHref(tender)} state={state === "Brouillon" ? { step: draftStep(tender) } : undefined} className={`${CARD} flex h-full flex-col overflow-hidden transition hover:border-lime`}>
              <span className="relative block">
                <Picture src={tenderImageUrl(tender)} />
                <span className="absolute left-3 top-3">
                  <StatePill state={state} />
                </span>
                {!!tender.applications && (
                  <span className="absolute right-3 top-3 rounded-full bg-[#000000]/65 px-3 py-1 text-[13px] font-bold text-[#ffffff]">
                    {tender.applications} candidature{tender.applications > 1 ? "s" : ""}
                  </span>
                )}
              </span>
              <span className="block px-4 py-3.5">
                <span className="block truncate text-base font-bold leading-snug text-ink" title={tender.title}>
                  {tender.title}
                </span>
                <span className="@container mt-2 block">
                <span className="flex min-h-6 items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-soft">
                    <CardIcon name="limite" className="h-5 w-5 shrink-0" />
                    <span className="truncate">
                      {/* Carte étroite (accueil) : l'icône suffit, sinon la date serait coupée. */}
                      {tender.deadlineAt ? <><span className="sr-only @[17rem]:not-sr-only">Limite : </span>{shortDate(tender.deadlineAt)}</> : "Sans date limite"}
                    </span>
                  </span>
                  <CardTimer state={state} deadline={tender.deadlineAt} />
                </span>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Bloc numéroté de la page d'un AO (30/12/2026) : rond numéroté et titre sur la même ligne.
export function NumberedCard({ n, title, aside, children }: { n: number; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <div className="mb-4 flex items-center gap-3">
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime text-[13px] font-bold text-[#16211a]">
          {n}
        </span>
        <h3 className="font-sans! min-w-0 flex-1 text-[17px] font-bold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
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
    onBack,
  }: {
    title: string;
    state?: TenderState; // absent dans le formulaire (demande de Kevin) : un AO en cours d'écriture est toujours un brouillon
    backTo: string;
    sections: HeaderSection<K>[];
    current: K;
    done?: (key: K) => boolean; // étapes déjà franchies du formulaire : coche à la place du numéro
    disabled?: boolean;
    onSelect: (key: K) => void;
    onBack?: () => void; // un détail est ouvert dans la section : la flèche et la section active ramènent à sa liste
  },
  ref: React.ForwardedRef<HTMLElement>
) {
  const navigate = useNavigate();
  return (
    <header ref={ref} className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label={onBack ? "Retour à la liste" : "Retour au suivi des AO"}
          onClick={() => (onBack ? onBack() : navigate(backTo))}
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
                  disabled={disabled || (active && !onBack)}
                  aria-current={active ? "step" : undefined}
                  aria-label={count ? `${label} (${count})` : label}
                  onClick={() => onSelect(key)}
                  className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-1.5 text-sm font-bold sm:gap-2 sm:px-2 sm:text-[15px] ${active ? `text-ink ${onBack ? "cursor-pointer" : ""}` : "cursor-pointer text-ink-soft hover:text-ink"}`}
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
