import type { CSSProperties } from "react";
import { Flame, Timer } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import type { SourceProfile, TenderCard } from "../../lib/api";
import { deadlineEnd, useNow } from "../../lib/countdown";
import { appHref } from "../../lib/urls";

// Encart « Clôturent bientôt » de la page Appels d'offres (ordinateur). Chaque AO a un anneau qui se vide à mesure
// que la date limite approche (plein = 30 jours ou plus), un point qui fait le tour de l'anneau en une minute
// (l'horloge tourne) et un compte à rebours à la seconde. Couleur : vert, orange sous 7 jours, rouge sous 3 jours.
const DAY = 86_400_000;
const SCALE_DAYS = 30;
const R = 26;
const CIRC = 2 * Math.PI * R;

const pad = (n: number) => String(n).padStart(2, "0");

function tone(days: number) {
  if (days < 3) return { stroke: "#F87171", text: "text-red-300", label: "Urgent" };
  if (days < 7) return { stroke: "#FBBF24", text: "text-amber-200", label: "Cette semaine" };
  return { stroke: "#9CCC65", text: "text-lime-2", label: null };
}

function Ring({ ms, now }: { ms: number; now: number }) {
  const days = ms / DAY;
  const t = tone(days);
  const fill = Math.max(0.04, Math.min(1, days / SCALE_DAYS));
  const whole = Math.floor(days);
  const sec = Math.floor(now / 1000) % 60;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={R} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="5" />
        <circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          stroke={t.stroke}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${CIRC * fill} ${CIRC}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      {/* La trotteuse : un point qui fait le tour en 60 s, calé sur les secondes réelles. */}
      <span
        aria-hidden="true"
        className="closing-hand absolute inset-0"
        style={{ "--start": `-${sec}s` } as CSSProperties}
      >
        <span className="absolute left-1/2 top-[1px] h-2 w-2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.6)]" />
      </span>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">
        {whole >= 1 ? (
          <span>
            <span className="block font-head text-[22px] font-bold text-white">{whole}</span>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-white/60">{whole === 1 ? "jour" : "jours"}</span>
          </span>
        ) : (
          <span className={`font-head text-[15px] font-bold ${t.text}`}>{pad(Math.floor(ms / 3_600_000))} h</span>
        )}
      </div>
    </div>
  );
}

function Ticker({ ms, compact = false }: { ms: number; compact?: boolean }) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (
    <span className={compact ? "whitespace-nowrap font-semibold tabular-nums" : "font-mono tabular-nums"}>
      {d > 0 && <>{d} j </>}
      {pad(h)}:{pad(m)}:{pad(s % 60)}
    </span>
  );
}

export default function ClosingSoon({
  tenders,
  sources,
  onSeeAll,
  compact = false,
}: {
  tenders: TenderCard[];
  sources: Map<string, SourceProfile>;
  onSeeAll: () => void;
  compact?: boolean;
}) {
  const now = useNow(1000);
  const rows = tenders
    .map((t) => ({ t, end: deadlineEnd(t.deadline_at) }))
    .filter((r): r is { t: TenderCard; end: number } => r.end !== null && r.end > now)
    .slice(0, 3);
  if (rows.length === 0) return null;

  if (compact) {
    // Téléphone et tablette : les 3 anneaux côte à côte, reliés par une frise horizontale.
    return (
      <aside
        aria-labelledby="closing-title-m"
        className="relative mt-6 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 xl:hidden"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-lime/20 blur-3xl" />
        <div className="relative flex items-center justify-between gap-3">
          <h2 id="closing-title-m" className="flex items-center gap-2 font-head text-base font-bold text-white">
            <span className="closing-tick inline-grid h-7 w-7 place-items-center rounded-full bg-lime/15">
              <Timer className="h-4 w-4 text-lime-2" aria-hidden="true" />
            </span>
            Clôturent bientôt
          </h2>
          <button type="button" onClick={onSeeAll} className="min-h-9 shrink-0 cursor-pointer text-sm font-semibold text-lime-2 hover:underline">
            Tout voir
          </button>
        </div>
        <ol className="relative mt-3 grid grid-cols-3 gap-2">
          <span aria-hidden="true" className="absolute left-[16%] right-[16%] top-8 border-t border-dashed border-white/20" />
          {rows.map(({ t, end }, i) => {
            const ms = end - now;
            const tn = tone(ms / DAY);
            const src = sources.get(t.source);
            return (
              <li key={t.id} className="closing-row relative min-w-0" style={{ animationDelay: `${i * 120}ms` }}>
                <a href={appHref(`/ao/${encodeURIComponent(t.id)}`)} className="flex flex-col items-center rounded-xl p-1 text-center transition hover:bg-white/[0.04]">
                  <span className={`relative rounded-full bg-darker ${i === 0 ? "closing-pulse" : ""}`}>
                    <Ring ms={ms} now={now} />
                  </span>
                  <span className="mt-2 flex max-w-full items-center gap-1 text-[11px] text-white/60">
                    {src && <SourceAvatar source={src} size={14} />}
                    <span className="truncate">{src?.name ?? "Source"}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-[12.5px] font-semibold leading-snug text-white">
                    {t.display_title || t.title}
                  </span>
                  <span className={`mt-1 flex items-center gap-1 whitespace-nowrap text-[11px] ${tn.text}`}>
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="closing-live absolute inline-flex h-full w-full rounded-full" style={{ background: tn.stroke }} />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: tn.stroke }} />
                    </span>
                    <Ticker ms={ms} compact />
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </aside>
    );
  }

  return (
    <aside
      aria-labelledby="closing-title"
      className="relative hidden overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-6 xl:block"
    >
      {/* Halo décoratif derrière l'en-tête. */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lime/20 blur-3xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div>
          <h2 id="closing-title" className="flex items-center gap-2 font-head text-xl font-bold text-white">
            <span className="closing-tick inline-grid h-8 w-8 place-items-center rounded-full bg-lime/15">
              <Timer className="h-4.5 w-4.5 text-lime-2" aria-hidden="true" />
            </span>
            Clôturent bientôt
          </h2>
          <p className="mt-1 text-[13px] text-white/60">Les 3 échéances les plus proches, en direct.</p>
        </div>
        <button type="button" onClick={onSeeAll} className="mt-1 shrink-0 cursor-pointer text-sm font-semibold text-lime-2 hover:underline">
          Tout voir
        </button>
      </div>

      <ol className="relative mt-5 grid gap-3">
        {/* Frise : un trait vertical relie les anneaux, du plus urgent au moins urgent. */}
        <span aria-hidden="true" className="absolute bottom-8 left-8 top-8 w-px border-l border-dashed border-white/20" />
        {rows.map(({ t, end }, i) => {
          const ms = end - now;
          const tn = tone(ms / DAY);
          const src = sources.get(t.source);
          return (
            <li key={t.id} className="closing-row relative" style={{ animationDelay: `${i * 120}ms` }}>
              <a
                href={appHref(`/ao/${encodeURIComponent(t.id)}`)}
                className="group flex items-center gap-4 rounded-2xl p-1.5 transition hover:bg-white/[0.04]"
              >
                <span className={`relative rounded-full bg-darker ${i === 0 ? "closing-pulse" : ""}`}>
                  <Ring ms={ms} now={now} />
                </span>
                <span className="min-w-0 flex-1 rounded-xl bg-white px-4 py-3 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.8)] transition group-hover:-translate-y-0.5">
                  <span className="flex items-center gap-2 text-[12px] text-ink-soft">
                    {src && <SourceAvatar source={src} size={18} />}
                    <span className="truncate font-semibold text-ink">{src?.name ?? "Source"}</span>
                    {i === 0 && (
                      <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        <Flame className="h-3 w-3" aria-hidden="true" />
                        Le plus proche
                      </span>
                    )}
                    {i > 0 && tn.label && (
                      <span className="ml-auto shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">{tn.label}</span>
                    )}
                  </span>
                  <span className="mt-1 line-clamp-2 text-[14.5px] font-bold leading-snug text-ink group-hover:text-lime-deep">
                    {t.display_title || t.title}
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-soft">
                    <span className="relative flex h-2 w-2">
                      <span className="closing-live absolute inline-flex h-full w-full rounded-full" style={{ background: tn.stroke }} />
                      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: tn.stroke }} />
                    </span>
                    Reste <Ticker ms={ms} />
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
