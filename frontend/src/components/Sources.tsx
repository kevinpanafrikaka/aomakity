import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Pause, Play } from "lucide-react";
import { ArrowLeft, ArrowRight, Plus } from "./icons/ControlIcons";
import SectionHeading from "./SectionHeading";
import VerifiedBadge from "./icons/VerifiedBadge";
import { fetchSources, type SourceProfile } from "../lib/api";
import { ago } from "../pages/SourcesPage";

// Sources de la page publique en carrousel (20/10/2026, demande de Kevin) : même modèle que la page « Notre équipe »
// d'Efficience Globale. Grande carte au centre, voisines inclinées et estompées, flèches + compteur « 03 / 20 » +
// Pause, barre de progression, puis un panneau de détail de la source active. Sources lues en direct, classées par
// nombre d'appels d'offres en cours, comme dans AOM World.

const AUTOPLAY_MS = 5000;

// Décalage le plus court entre une carte et la carte active, en tournant (la dernière est voisine de la première).
function offsetOf(index: number, active: number, total: number): number {
  let d = index - active;
  if (d > total / 2) d -= total;
  if (d < -total / 2) d += total;
  return d;
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function SourceVisual({ source, active }: { source: SourceProfile; active: boolean }) {
  const [failed, setFailed] = useState(false);
  if (source.logo_url && !failed) {
    return (
      <span className={`flex items-center justify-center rounded-full bg-white shadow-[0_6px_16px_rgba(0,0,0,0.25)] ${active ? "h-[68px] w-[68px]" : "h-14 w-14"}`}>
        <img src={source.logo_url} alt="" loading="lazy" onError={() => setFailed(true)} className="h-[72%] w-[72%] object-contain" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="font-head text-[44px] font-bold leading-none text-lime-2">
      {source.initials ?? source.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export default function Sources() {
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false); // choix de la personne (bouton Pause)
  const [held, setHeld] = useState(false); // survol ou focus clavier : on n'avance pas sous ses yeux
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const swipeX = useRef<number | null>(null);
  const swiped = useRef(false); // un glissement ne doit pas compter comme un clic sur la carte voisine

  useEffect(() => {
    fetchSources()
      .then((list) => setSources([...list].sort((a, b) => b.tender_count - a.tender_count || a.name.localeCompare(b.name, "fr"))))
      .catch(() => setSources([]));
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Défilement automatique seulement quand la section est à l'écran.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const total = sources?.length ?? 0;
  const go = useCallback((step: number) => setActive((i) => (total ? (i + step + total) % total : 0)), [total]);
  const running = total > 1 && visible && !paused && !held && !reducedMotion;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => go(1), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [running, active, go]);

  if (sources && sources.length === 0) return null;
  const current = sources?.[active] ?? null;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section ref={sectionRef} className="overflow-hidden px-5 py-16 sm:px-6 md:py-24 lg:px-10 2xl:px-14">
      <div className="mx-auto max-w-[1600px]">
        <SectionHeading
          badge="Sources de données"
          pre={total > 0 ? `${total} sources` : "Des sources"}
          highlight="consultées"
          post="automatiquement"
          tone="lime"
          align="left"
        />
        <p className="mt-5 max-w-2xl text-ink-soft">
          Plateformes publiques, bailleurs, organisations régionales et presse. Chaque avis renvoie vers sa source.
        </p>

        {sources && current && (
          <div
            role="region"
            aria-roledescription="carrousel"
            aria-label="Sources de données"
            className="mx-auto mt-10 max-w-5xl lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-12"
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") go(-1);
              if (event.key === "ArrowRight") go(1);
            }}
          >
            {/* Colonne de gauche (à partir de lg) : cartes + commandes ; le panneau de détail passe à droite. */}
            <div className="min-w-0">
            <div
              className="relative h-[250px] touch-pan-y overflow-x-clip sm:h-[290px] [perspective:1200px]"
              onPointerDown={(event) => {
                swipeX.current = event.clientX;
                swiped.current = false;
              }}
              onPointerUp={(event) => {
                if (swipeX.current === null) return;
                const dx = event.clientX - swipeX.current;
                swipeX.current = null;
                if (Math.abs(dx) > 40) {
                  swiped.current = true;
                  go(dx < 0 ? 1 : -1);
                }
              }}
            >
              {sources.map((source, index) => {
                const d = offsetOf(index, active, total);
                if (Math.abs(d) > 2) return null;
                const isActive = d === 0;
                const side = Math.sign(d);
                const transform = isActive
                  ? "translateX(-50%) scale(1)"
                  : `translateX(calc(-50% + ${d} * var(--slide-gap))) scale(${Math.abs(d) === 1 ? 0.88 : 0.76}) rotateY(${-side * 8}deg)`;
                const Card = isActive ? "div" : "button";
                return (
                  <div
                    key={source.id}
                    role="group"
                    aria-roledescription="diapositive"
                    aria-label={`${index + 1} sur ${total} : ${source.name}`}
                    aria-hidden={!isActive}
                    style={{ transform, zIndex: 30 - Math.abs(d) * 10, opacity: Math.abs(d) === 2 ? 0 : 1 }}
                    className={`absolute left-1/2 top-1/2 -mt-[110px] h-[220px] w-[170px] [--slide-gap:156px] transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none sm:-mt-[130px] sm:h-[260px] sm:w-[200px] sm:[--slide-gap:214px] ${
                      Math.abs(d) === 2 ? "pointer-events-none" : ""
                    }`}
                  >
                    {/* Les cartes voisines se cliquent à la souris ou au doigt ; au clavier, on passe par les flèches (elles sont
                        masquées aux lecteurs d'écran, donc jamais focalisables). */}
                    <Card
                      {...(isActive ? {} : { type: "button" as const, tabIndex: -1, onClick: () => !swiped.current && setActive(index) })}
                      className={`relative flex h-full w-full flex-col ${isActive ? "" : "cursor-pointer"} overflow-hidden rounded-2xl text-left ${
                        isActive
                          ? "bg-[linear-gradient(170deg,#2f4b39_0%,#1b2a20_55%,#121a14_100%)] shadow-[0_24px_60px_rgba(22,33,26,0.35)] ring-2 ring-lime-2"
                          : "bg-[linear-gradient(170deg,#7a9583_0%,#56705e_55%,#46594c_100%)] shadow-[0_14px_36px_rgba(22,33,26,0.18)]"
                      }`}
                    >
                      {!isActive && (
                        <span aria-hidden="true" className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/40 bg-white/10 text-white">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span className={`flex flex-1 items-center justify-center pt-4 ${isActive ? "" : "opacity-80"}`}>
                        <SourceVisual source={source} active={isActive} />
                      </span>
                      <span className="block px-4 pb-4">
                        <span className="flex items-start gap-1.5">
                          <span className="font-head text-[17px] font-bold leading-[1.15] text-white [text-wrap:balance] sm:text-[18px]">{source.name}</span>
                          {source.verified === 1 && <VerifiedBadge className="mt-0.5 h-4 w-4" />}
                        </span>
                        <span className="mt-1 block text-xs text-white/75">
                          {source.tender_count === 0 ? "Aucun AO en cours" : `${source.tender_count} AO en cours`}
                        </span>
                      </span>
                    </Card>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button type="button" onClick={() => go(-1)} aria-label="Source précédente" className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-line">
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <span className="min-w-[64px] text-center text-sm tabular-nums text-ink-soft">
                {pad(active + 1)} / {pad(total)}
              </span>
              <button type="button" onClick={() => go(1)} aria-label="Source suivante" className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink hover:bg-line">
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
              {!reducedMotion && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-pressed={paused}
                  className="ml-2 inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink hover:bg-line"
                >
                  {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
                  {paused ? "Lecture" : "Pause"}
                </button>
              )}
            </div>
            {/* Barre de progression : se remplit pendant le défilement automatique, reste à la position de la source sinon. */}
            <div className="mx-auto mt-4 h-0.5 w-44 overflow-hidden rounded-full bg-line" aria-hidden="true">
              {running ? (
                <div key={active} className="h-full bg-lime" style={{ animation: `source-progress ${AUTOPLAY_MS}ms linear forwards` }} />
              ) : (
                <div className="h-full bg-lime transition-[width] duration-300" style={{ width: `${((active + 1) / total) * 100}%` }} />
              )}
            </div>
            </div>

            <div aria-live={running ? "off" : "polite"} className="mt-8 rounded-2xl border border-line bg-surface p-6 sm:p-8 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:gap-10 lg:mt-0 lg:block">
              <div>
                <h3 className="font-head text-[28px] font-bold leading-tight text-ink sm:text-[32px]">{current.name}</h3>
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-soft">
                  {current.verified === 1 ? (
                    <>
                      <VerifiedBadge className="h-4 w-4" /> Source vérifiée
                    </>
                  ) : (
                    "Source relayée"
                  )}
                </p>
              </div>
              <div className="mt-5 md:mt-0 lg:mt-5">
                {current.description && <p className="leading-relaxed text-ink-soft">{current.description}</p>}
                <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                  <div>
                    <dt className="text-xs text-ink-soft">AO en cours</dt>
                    <dd className="font-head text-2xl font-bold text-ink">{current.tender_count}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-soft">Dernier avis</dt>
                    <dd className="font-head text-2xl font-bold text-ink">{ago(current.latest_at) ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-soft">Abonnés</dt>
                    <dd className="font-head text-2xl font-bold text-ink">{current.follower_count}</dd>
                  </div>
                </dl>
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <a href={`/sources/${current.slug}`} className="inline-flex min-h-11 items-center rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-lime-2">
                    Voir ses appels d'offres
                  </a>
                  {hostOf(current.url) && (
                    <a href={current.url!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
                      {hostOf(current.url)}
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
