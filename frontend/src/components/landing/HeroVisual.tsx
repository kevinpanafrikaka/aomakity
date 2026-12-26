import { useEffect, useState } from "react";
import { Bell, MapPin, Sparkles, Tag, Timer } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import { parseSummaryDetails, type SourceProfile, type TenderCard } from "../../lib/api";
import { deadlineEnd, formatRemaining } from "../../lib/countdown";

// Visuel du hero (ordinateur seulement, 25/12/2026) : le produit lui-même plutôt qu'une photo. Une vraie carte d'AO
// (le plus récent du fil, avec son résumé IA), une notification et le rapport du jour, empilés et légèrement décalés.
// Rien n'est inventé : sans AO chargé, rien ne s'affiche ; sans résumé, l'encadré « Résumé IA » est omis.
// Animation légère (25/12/2026, accord de Kevin) : entrée en glissant, puis les 3 derniers AO défilent toutes les
// 6 secondes en fondu ; pause au survol ; rien ne bouge si l'appareil demande de réduire les animations.
const ROTATE_MS = 6000;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export default function HeroVisual({
  tenders,
  sourceById,
  inline = false,
}: {
  tenders: TenderCard[];
  sourceById: Map<string, SourceProfile>;
  // inline : version compacte placée entre le texte et la recherche, sous 1 280 px (26/12/2026, demande de Kevin).
  inline?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (tenders.length < 2 || paused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % tenders.length), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [tenders.length, paused]);

  const tender = tenders[index % Math.max(tenders.length, 1)];
  if (!tender) return null;
  const source = sourceById.get(tender.source);
  const title = tender.display_title || tender.title;
  const summary = parseSummaryDetails(tender.summary_details)?.accroche || tender.summary;
  const end = deadlineEnd(tender.deadline_at);
  const remaining = end === null ? null : formatRemaining(end - Date.now());

  return (
    <div
      aria-hidden="true"
      className={inline ? "relative mt-7 max-w-xl select-none pr-2 xl:hidden" : "relative hidden select-none xl:block"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        style={{ "--d": "250ms" } as React.CSSProperties}
        className={`hero-in z-20 flex items-center gap-3 rounded-xl bg-white/95 shadow-2xl ring-1 ring-black/5 ${
          inline ? "relative -mb-4 ml-1 w-64 p-2.5" : "absolute -left-8 -top-2 w-72 p-3 xl:w-80"
        }`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
          <Bell className="h-4 w-4" />
        </span>
        <div key={tender.id} className="hero-fade min-w-0">
          <p className="text-[13px] font-bold text-ink">Nouvel appel d'offres pour toi</p>
          <p className="truncate text-xs text-ink-soft">
            {[tender.sector, tender.region].filter(Boolean).join(" · ") || "Dans ton secteur"}
          </p>
        </div>
      </div>

      <div className={`hero-in relative z-10 ${inline ? "mt-0" : "mt-12 xl:mt-14"}`}>
        <div className={`rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 ${inline ? "rotate-[1deg] px-4 pb-8 pt-7" : "rotate-[1.5deg] p-5 xl:p-7"}`}>
          <div key={tender.id} className="hero-fade">
            <div className="flex items-center gap-2 text-[13px] text-ink-soft">
              {source && <SourceAvatar source={source} size={22} />}
              <span className="font-semibold text-ink">{source?.name ?? "Source"}</span>
              {remaining && !remaining.closed && (
                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-ink-soft">
                  <Timer className="h-3.5 w-3.5" />
                  Reste {remaining.text}
                </span>
              )}
            </div>
            <p className={`mt-3 font-bold leading-snug text-ink ${inline ? "line-clamp-2 text-[15px]" : "line-clamp-3 text-[16px] xl:mt-4 xl:text-[20px]"}`}>{title}</p>
            {summary && !inline && (
              <div className="mt-3 rounded-lg bg-[#f3f7ee] p-3 xl:mt-4 xl:p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime-deep">
                  <Sparkles className="h-3.5 w-3.5" />
                  Résumé IA
                </p>
                <p className="mt-1 line-clamp-3 text-[13px] leading-relaxed xl:line-clamp-4 xl:text-[14.5px] text-ink-soft">{summary}</p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs xl:mt-4 xl:text-[13px] text-ink-soft">
              {tender.region && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-lime" />
                  {tender.region}
                </span>
              )}
              {tender.sector && (
                <span className="inline-flex items-center gap-1">
                  <Tag className="h-3.5 w-3.5 text-lime" />
                  {tender.sector}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div
        style={{ "--d": "500ms" } as React.CSSProperties}
        className={`hero-in relative z-20 -mt-5 ml-auto rounded-xl bg-lime text-ink shadow-2xl ${
          inline ? "mr-1 w-56 p-2.5" : "mr-6 w-64 p-3 xl:mr-0 xl:w-72 xl:p-4"
        }`}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">Rapport du jour</p>
        <p className="mt-1 text-sm font-bold">Les AO de tes secteurs, chaque matin</p>
      </div>
    </div>
  );
}
