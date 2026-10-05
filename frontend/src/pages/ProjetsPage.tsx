import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, LoaderCircle, Search } from "lucide-react";
import { formatDate } from "../components/TenderItem";
import { fetchProjects, type DevProject, type ProjectsResult } from "../lib/api";

// Projets de développement en Guinée (02/10/2026) : projets de l'ONU et des grands bailleurs, publiés en données ouvertes (standard IATI).
// Ce ne sont pas des appels d'offres : c'est ce qui se prépare et se finance, pour repérer les futurs marchés.
const STATUS_LABEL: Record<string, string> = { planned: "À venir", implementation: "En cours", completed: "Terminé", other: "Statut inconnu" };
const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

// Phase estimée d'après les dates de début et de fin (indicatif : un projet n'achète pas selon un calendrier fixe). Sert à repérer
// QUAND les marchés d'un projet sortent probablement : études et équipements au démarrage, travaux et fournitures en cours de route, évaluations à la fin.
interface Phase {
  pct: number; // avancement 0-100 entre début et fin
  label: string;
  hint: string;
  tone: string;
}

export function projectPhase(start: string | null, end: string | null, now = Date.now()): Phase | null {
  const s = start ? Date.parse(start) : NaN;
  const e = end ? Date.parse(end) : NaN;
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
  const pct = Math.max(0, Math.min(100, ((now - s) / (e - s)) * 100));
  if (now < s) return { pct: 0, label: "À venir", hint: "Marchés d'études et de préparation à prévoir", tone: "bg-[#e8f0fb] text-[#2a5db0] dark:bg-blue-950 dark:text-blue-300" };
  if (now > e) return { pct: 100, label: "Terminé", hint: "Plus de nouveaux marchés attendus", tone: "bg-surface text-ink-soft" };
  if (pct < 15) return { pct, label: "Démarrage", hint: "Études, équipements, assistance technique", tone: "bg-lime/25 text-lime-deep" };
  if (pct < 85) return { pct, label: "En déploiement", hint: "Travaux, fournitures, prestations", tone: "bg-lime/20 text-lime-deep" };
  return { pct, label: "Fin de projet", hint: "Évaluations, audits, clôture", tone: "bg-[#fdf1dc] text-[#a35f00] dark:bg-amber-950 dark:text-amber-300" };
}

const MONTH_YEAR = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric" });
const monthYear = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? MONTH_YEAR.format(new Date(iso)) : "?");

function Timeline({ start, end, phase }: { start: string | null; end: string | null; phase: Phase }) {
  return (
    <div className="mt-3" role="img" aria-label={`Projet du ${monthYear(start)} au ${monthYear(end)} : ${phase.label}, ${Math.round(phase.pct)} % de la durée écoulée`}>
      <div className="relative h-2 rounded-full bg-[#e8ece4]">
        <div className="h-2 rounded-full bg-lime/70" style={{ width: `${phase.pct}%` }} />
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink shadow" style={{ left: `${phase.pct}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-ink-soft">
        <span>{monthYear(start)}</span>
        <span>{monthYear(end)}</span>
      </div>
    </div>
  );
}

function ProjectCard({ project }: { project: DevProject }) {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState(false); // traduction française automatique par défaut, texte d'origine à la demande
  const translated = !!project.title_fr;
  const shownTitle = translated && !original ? project.title_fr! : project.title;
  const shownDescription = translated && !original ? project.description_fr ?? project.description : project.description;
  const start = formatDate(project.start_at);
  const end = formatDate(project.end_at);
  const long = (shownDescription?.length ?? 0) > 220;
  const phase = projectPhase(project.start_at, project.end_at);
  return (
    <article className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="rounded-full bg-ink px-2.5 py-1 text-white">{project.publisher}</span>
        {project.sector && <span className="rounded-full bg-surface px-2.5 py-1 text-ink-soft">{project.sector}</span>}
        <span className={`rounded-full px-2.5 py-1 ${phase?.tone ?? "bg-lime/20 text-lime-deep"}`}>{phase?.label ?? STATUS_LABEL[project.status ?? "other"] ?? "Statut inconnu"}</span>
      </div>
      <h3 className="mt-3 font-head text-lg font-bold leading-snug text-ink">{shownTitle}</h3>
      {shownDescription && (
        <p lang={translated && !original ? "fr" : undefined} className={`mt-2 text-[15px] leading-relaxed text-ink-soft ${open ? "" : "line-clamp-3"}`}>{shownDescription}</p>
      )}
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 cursor-pointer text-sm font-bold text-ink hover:underline">
          {open ? "Voir moins" : "… Voir plus"}
        </button>
      )}
      {translated && (
        <p className="mt-2 text-xs text-ink-soft">
          {original ? "Texte d'origine." : "Traduit automatiquement."}{" "}
          <button type="button" onClick={() => setOriginal(!original)} className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-lime">
            {original ? "Voir la traduction" : "Voir l'original"}
          </button>
        </p>
      )}
      {phase ? (
        <>
          <Timeline start={project.start_at} end={project.end_at} phase={phase} />
          <p className="mt-1 text-sm text-ink-soft">
            <span className="font-semibold text-ink">{phase.label}</span> · {phase.hint} <span className="text-xs">(estimation d'après les dates)</span>
          </p>
        </>
      ) : (
        (start || end) && <p className="mt-3 text-sm text-ink-soft">Période : <span className="font-semibold text-ink">{start ?? "?"} → {end ?? "?"}</span></p>
      )}
      <p className="mt-2 text-sm text-ink-soft">
        {project.budget_eur ? (
          <>
            {/(global|mondial)/i.test(`${project.title} ${project.title_fr ?? ""}`) ? "Budget annoncé (programme mondial) : " : "Budget annoncé : "}
            <span className="font-semibold text-ink">{EUR.format(project.budget_eur)}</span>
          </>
        ) : (
          "Budget non publié"
        )}
      </p>
      <a href={project.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-ink hover:underline">
        Voir la fiche d'origine <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </article>
  );
}

export default function ProjetsPage({ query }: { query?: string }) {
  const [own, setQ] = useState("");
  const q = query !== undefined ? query : own;
  const [publisher, setPublisher] = useState("");
  const [sector, setSector] = useState("");
  const [data, setData] = useState<ProjectsResult | null>(null);
  const [items, setItems] = useState<DevProject[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const seq = useRef(0);

  const load = useCallback(
    async (nextPage: number) => {
      const mine = ++seq.current;
      setLoading(true);
      setError(false);
      try {
        const result = await fetchProjects({ q: q.trim() || undefined, publisher: publisher || undefined, sector: sector || undefined, page: nextPage });
        if (mine !== seq.current) return;
        setData(result);
        setItems((previous) => (nextPage === 1 ? result.projects : [...previous, ...result.projects]));
        setPage(nextPage);
      } catch {
        if (mine === seq.current) setError(true);
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    },
    [q, publisher, sector]
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(1), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const total = data?.pagination.total ?? 0;
  const hasMore = items.length < total;
  const select = "min-h-11 min-w-0 rounded-lg border border-line bg-white px-3 text-[15px] text-ink focus:outline-2 focus:outline-lime";

  return (
    <div className="pb-6">
      <section className="rounded-xl border border-line bg-gradient-to-b from-[#eef6e0] via-white via-60% to-white p-4 dark:from-[#1b2a1a] dark:via-darker dark:to-darker sm:p-5">
        <h1 className="font-head text-2xl font-bold text-ink sm:text-3xl">AOM Projets</h1>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
          Ce que les bailleurs financent en Guinée, et à quel moment les marchés vont sortir. Ce sont des projets, pas des appels d'offres.
        </p>
        {data && data.sectors.length > 0 && (
          <div className="mt-4 rounded-xl border border-line bg-white/80 p-3.5">
            <p className="text-sm font-bold text-ink">Où va le financement <span className="font-normal text-ink-soft">· nombre de projets par secteur</span></p>
            <ul className="mt-2 space-y-1.5">
              {data.sectors.slice(0, 6).map((sec) => {
                const max = data.sectors[0]?.n ?? 1;
                const active = sector === sec.name;
                return (
                  <li key={sec.name}>
                    <button
                      type="button"
                      onClick={() => setSector(active ? "" : sec.name)}
                      aria-pressed={active}
                      className={`group grid min-h-9 w-full cursor-pointer grid-cols-[minmax(0,8.5rem)_1fr_2rem] items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm sm:grid-cols-[15rem_1fr_2.5rem] ${active ? "bg-lime/15" : "hover:bg-surface"}`}
                    >
                      <span className={`leading-tight ${active ? "font-bold text-ink" : "text-ink-soft group-hover:text-ink"}`}>{sec.name}</span>
                      <span className="h-2.5 rounded-full bg-[#e8ece4]">
                        <span className="block h-2.5 rounded-full bg-lime" style={{ width: `${Math.max(4, (sec.n / max) * 100)}%` }} />
                      </span>
                      <span className="text-right font-semibold tabular-nums text-ink">{sec.n}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1.5 text-xs text-ink-soft">Touche un secteur pour filtrer la liste.</p>
          </div>
        )}
        {query === undefined && <label className="relative mt-4 block">
          <span className="sr-only">Rechercher un projet</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
          <input
            type="search"
            value={own}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Rechercher un projet (santé, eau, route, éducation…)"
            className="min-h-12 w-full rounded-full border border-line bg-white pl-12 pr-4 text-[16px] text-ink shadow-sm placeholder:text-ink-soft focus:outline-2 focus:outline-lime"
          />
        </label>}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <select aria-label="Organisme" value={publisher} onChange={(event) => setPublisher(event.target.value)} className={select}>
            <option value="">Tous les organismes</option>
            {data?.publishers.map((p) => (
              <option key={p.ref} value={p.ref}>{p.name} ({p.n})</option>
            ))}
          </select>
          <select aria-label="Secteur" value={sector} onChange={(event) => setSector(event.target.value)} className={select}>
            <option value="">Tous les secteurs</option>
            {data?.sectors.map((s) => (
              <option key={s.name} value={s.name}>{s.name} ({s.n})</option>
            ))}
          </select>
        </div>
        {data && <p className="mt-3 text-sm font-semibold text-ink-soft">{total} projet{total > 1 ? "s" : ""}</p>}
      </section>

      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les projets. Réessaie dans un instant.</p>}
      <div className="mt-4 space-y-3">
        {items.map((project) => (
          <ProjectCard key={project.aid} project={project} />
        ))}
      </div>
      {loading && (
        <div className="flex justify-center py-10">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
      {!loading && !error && items.length === 0 && (
        <p className="mt-6 rounded-xl border border-dashed border-line bg-white p-6 text-center text-ink-soft">
          Aucun projet pour cette recherche. Les projets sont mis à jour chaque jour.
        </p>
      )}
      {!loading && hasMore && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => void load(page + 1)} className="min-h-11 cursor-pointer rounded-lg bg-ink px-6 text-sm font-bold text-white hover:opacity-90">
            Voir plus de projets
          </button>
        </div>
      )}
      <p className="mt-6 text-xs leading-relaxed text-ink-soft">
        Source : données ouvertes publiées par chaque organisme selon le standard IATI (International Aid Transparency Initiative), lues via d-portal.org. Les montants sont
        indicatifs (convertis en euros) et peuvent couvrir un programme mondial, pas seulement la Guinée. Les phases sont estimées d'après les dates de début et de fin.
        Vérifie toujours sur la fiche d'origine.
      </p>
    </div>
  );
}
