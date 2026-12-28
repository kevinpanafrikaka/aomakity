import type { ReactNode } from "react";
import { CalendarDays, ImageIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { deadlineMs, tenderImageUrl, tenderState, type IssuerTender, type TenderState } from "../lib/issuer";

// Pièces communes de l'espace émetteur (28/12/2026) : un tableau de bord, pas un fil.
export const BTN =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-lime px-5 py-2.5 text-[15px] font-bold text-[#16211a] transition hover:bg-lime-2 disabled:cursor-not-allowed disabled:opacity-60";
export const BTN_LIGHT =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-white px-5 py-2.5 text-[15px] font-bold text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";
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

export function TenderCards({ tenders }: { tenders: IssuerTender[] }) {
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {tenders.map((tender) => {
        const state = tenderState(tender);
        const soon = state === "En cours" && tender.deadlineAt && deadlineMs(tender.deadlineAt) - Date.now() < 2 * 86_400_000;
        return (
          <li key={tender.id}>
            <Link to={tenderHref(tender)} className={`${CARD} flex h-full flex-col overflow-hidden transition hover:border-lime`}>
              <span className="relative block">
                <Picture src={tenderImageUrl(tender)} />
                <span className="absolute left-3 top-3">
                  <StatePill state={state} />
                </span>
              </span>
              <span className="flex flex-1 flex-col p-4">
                <span className="line-clamp-2 text-base font-bold leading-snug text-ink">{tender.title}</span>
                <span className={`mt-auto flex items-center gap-1.5 pt-3 text-sm ${soon ? "font-bold text-[#b3401f] dark:text-[#ff9d7d]" : "text-ink-soft"}`}>
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {tender.deadlineAt ? formatDeadline(tender.deadlineAt) : "Sans date limite"}
                </span>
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
