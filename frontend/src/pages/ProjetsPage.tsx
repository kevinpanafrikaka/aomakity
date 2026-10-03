import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, LoaderCircle, Search } from "lucide-react";
import { formatDate } from "../components/TenderItem";
import { fetchProjects, type DevProject, type ProjectsResult } from "../lib/api";

// Projets de développement en Guinée (02/10/2026) : projets de l'ONU et des grands bailleurs, publiés en données ouvertes (standard IATI).
// Ce ne sont pas des appels d'offres : c'est ce qui se prépare et se finance, pour repérer les futurs marchés.
const STATUS_LABEL: Record<string, string> = { planned: "À venir", implementation: "En cours", completed: "Terminé", other: "Statut inconnu" };
const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

function ProjectCard({ project }: { project: DevProject }) {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState(false); // traduction française automatique par défaut, texte d'origine à la demande
  const translated = !!project.title_fr;
  const shownTitle = translated && !original ? project.title_fr! : project.title;
  const shownDescription = translated && !original ? project.description_fr ?? project.description : project.description;
  const start = formatDate(project.start_at);
  const end = formatDate(project.end_at);
  const long = (shownDescription?.length ?? 0) > 220;
  return (
    <article className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="rounded-full bg-ink px-2.5 py-1 text-white">{project.publisher}</span>
        {project.sector && <span className="rounded-full bg-[#f0f3ee] px-2.5 py-1 text-ink-soft">{project.sector}</span>}
        <span className="rounded-full bg-lime/20 px-2.5 py-1 text-[#4f7a22]">{STATUS_LABEL[project.status ?? "other"] ?? "Statut inconnu"}</span>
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
          {original ? "Texte d'origine (anglais)." : "Traduit automatiquement de l'anglais."}{" "}
          <button type="button" onClick={() => setOriginal(!original)} className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-lime">
            {original ? "Voir la traduction" : "Voir l'original"}
          </button>
        </p>
      )}
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {(start || end) && (
          <div>
            <dt className="inline text-ink-soft">Période : </dt>
            <dd className="inline font-semibold text-ink">{start ?? "?"} → {end ?? "?"}</dd>
          </div>
        )}
        {project.budget_eur && (
          <div>
            <dt className="inline text-ink-soft">Budget engagé (environ) : </dt>
            <dd className="inline font-semibold text-ink">{EUR.format(project.budget_eur)}</dd>
          </div>
        )}
      </dl>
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
      <section className="rounded-xl border border-line bg-gradient-to-b from-[#eef6e0] via-white via-60% to-white p-4 sm:p-5">
        <h1 className="font-head text-2xl font-bold text-ink sm:text-3xl">AOM Projets</h1>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
          Les projets de l'ONU et des grands bailleurs en Guinée (Banque mondiale, Banque africaine de développement, Gavi…). Ce sont des projets, pas des appels d'offres : ils
          montrent ce qui se prépare et se finance, pour anticiper les futurs marchés.
        </p>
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
          <button type="button" onClick={() => void load(page + 1)} className="min-h-11 cursor-pointer rounded-full bg-ink px-6 text-sm font-bold text-white">
            Voir plus de projets
          </button>
        </div>
      )}
      <p className="mt-6 text-xs leading-relaxed text-ink-soft">
        Source : données ouvertes publiées par chaque organisme selon le standard IATI (International Aid Transparency Initiative), lues via d-portal.org. Les montants sont
        indicatifs (convertis en euros). Vérifie toujours sur la fiche d'origine.
      </p>
    </div>
  );
}
