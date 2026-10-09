import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, CalendarClock, ChevronDown, ExternalLink, LoaderCircle, Rocket, Search, Target, TrendingUp } from "lucide-react";
import { formatDate, Tag2 } from "../components/TenderItem";
import {
  fetchProjects,
  fetchProjectTransactions,
  recordProjectEvent,
  rememberNext,
  toggleProjectSave,
  MIN_COUNT_DISPLAY,
  type DevProject,
  type ProjectsResult,
  type ProjectTransaction,
} from "../lib/api";
import { HERO_SECTION, HeroTiles } from "../components/app/HeroParts";
import Dropdown from "../components/app/Dropdown";
import ShareSheet from "../components/ShareSheet";
import { SourceAvatar } from "../components/SourceBadge";
import { SavesIcon, SharesIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import { buildProjectsSentence, cardTitle } from "../lib/greeting-cards";

// Projets de développement en Guinée (02/10/2026) : projets de l'ONU et des grands bailleurs, publiés en données ouvertes (standard IATI).
// Ce ne sont pas des appels d'offres : c'est ce qui se prépare et se finance, pour repérer les futurs marchés.
const STATUS_LABEL: Record<string, string> = { planned: "À venir", implementation: "En cours", completed: "Terminé", other: "Statut inconnu" };

// Menu « Type » (09/10/2026, demande de Kevin) : type de bailleur, pas de type de marché (un projet n'en a pas).
// Options fixes, comme le menu Type d'Appels d'offres (Fournitures/Travaux/...) — la classification elle-même vit
// côté serveur (workers/tenders/src/insights.ts, DONOR_TYPE) car c'est elle qui filtre les lignes.
const DONOR_TYPES = [
  { value: "un", label: "Agence ONU" },
  { value: "eu", label: "Union européenne" },
  { value: "bilateral", label: "Coopération bilatérale" },
  { value: "bank", label: "Banque de développement" },
  { value: "fund", label: "Fonds vertical" },
];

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

// Pastilles de secteur « Où va le financement » (08/10/2026, demande de Kevin : mêmes boutons filtre que les
// secteurs d'AOM Awards, à la place des barres). data.sectors vient déjà trié par n DESC côté serveur, donc
// l'ordre d'affichage reprend celui du tri sans recalcul ici.
function SectorPills({ sector, setSector, counts }: { sector: string; setSector: (v: string) => void; counts: Array<{ name: string; n: number }> }) {
  return (
    <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filtrer par secteur">
      <button
        type="button"
        onClick={() => setSector("")}
        aria-pressed={sector === ""}
        className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${
          sector === "" ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime hover:text-ink"
        }`}
      >
        Tous les secteurs
      </button>
      {counts.map((sec) => {
        const active = sector === sec.name;
        return (
          <button
            key={sec.name}
            type="button"
            onClick={() => setSector(active ? "" : sec.name)}
            aria-pressed={active}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-4 text-sm font-semibold ${
              active ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime hover:text-ink"
            }`}
          >
            {sec.name}
            <span className={active ? "text-ink-soft" : "text-ink-soft/70"}>({sec.n})</span>
          </button>
        );
      })}
    </div>
  );
}

// Avatar à initiales du bailleur (08/10/2026, carte dans le style des cartes AO) : un projet n'a pas de « source »
// gérée par AOMakity (pas de fiche, pas de logo), donc un rond à initiales sur une couleur déterministe, comme
// pour les entreprises sans logo (EntreprisesPage.tsx).
const AVATAR_COLORS = ["#5C6BC0", "#26A69A", "#8D6E63", "#7CB342", "#EF6C00", "#AB47BC", "#546E7A"];
function autoAvatar(name: string): { initials: string; color: string } {
  const words = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1);
  const initials = ((words[0]?.[0] ?? name[0] ?? "?") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { initials, color: AVATAR_COLORS[h % AVATAR_COLORS.length] as string };
}

// Barre de stats d'un projet (08/10/2026, même design que TenderActions.tsx, mais branchée sur les routes
// /tenders/projects/:aid/… — un projet n'est pas un tenders.id, donc les composants génériques ne s'appliquent
// pas tels quels). Pas de bouton PDF : un projet n'a pas de document à télécharger.
const BAR_BUTTON =
  "inline-flex min-h-[3.75rem] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[12px] font-semibold text-ink-soft hover:bg-surface sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm";

function ProjectCountLabel({ count, plural }: { count: number; plural: string }) {
  return <span className="max-w-full truncate tabular-nums">{count >= MIN_COUNT_DISPLAY ? count : plural}</span>;
}

function ProjectViewsStat({ count }: { count: number }) {
  return (
    <span
      className="inline-flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[12px] font-semibold text-ink-soft/80 sm:min-h-11 sm:flex-row sm:gap-1.5 sm:text-sm"
      title={`${count} vue${count > 1 ? "s" : ""}`}
    >
      <ViewsIcon className="h-5 w-5 shrink-0" />
      <ProjectCountLabel count={count} plural="Vues" />
    </span>
  );
}

function ProjectSaveButton({ aid, saved, onChange, count }: { aid: string; saved: boolean; onChange: (saved: boolean) => void; count: number }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleProjectSave(aid);
      if (result === null) {
        rememberNext(window.location.pathname + window.location.search);
        navigate("/inscription");
        return;
      }
      onChange(result);
    } catch {
      // échec réseau : l'état ne change pas
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={handleClick} aria-pressed={saved} className={`${BAR_BUTTON} ${saved ? "text-lime" : "text-ink-soft"}`}>
      <SavesIcon className="h-5 w-5 shrink-0" />
      <ProjectCountLabel count={count} plural="Favoris" />
    </button>
  );
}

function ProjectShareButton({ aid, url, title, count }: { aid: string; url: string; title: string; count: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={BAR_BUTTON}>
        <SharesIcon className="h-5 w-5 shrink-0" />
        <ProjectCountLabel count={count} plural="Partages" />
      </button>
      <ShareSheet open={open} onClose={() => setOpen(false)} url={url} title={title} onShared={() => recordProjectEvent(aid, "share")} />
    </>
  );
}

// Pas de fiche AOMakity dédiée à un projet : « Clics » renvoie vers la fiche d'origine (d-portal), comme le
// faisait le lien « Voir la fiche d'origine » qu'il remplace.
function ProjectOpenButton({ aid, url, count }: { aid: string; url: string; count: number }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => recordProjectEvent(aid, "open")} className={BAR_BUTTON}>
      <ExternalLink className="h-5 w-5 shrink-0" aria-hidden="true" />
      <ProjectCountLabel count={count} plural="Clics" />
    </a>
  );
}

// Une vue = la carte reste visible (au moins la moitié) pendant 1,5 s, comme sur les cartes AO. Une seule fois par
// carte et par chargement de page.
const seenProjects = new Set<string>();
function useProjectViewOnce(aid: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || seenProjects.has(aid) || typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            if (seenProjects.has(aid)) return;
            seenProjects.add(aid);
            recordProjectEvent(aid, "view");
            observer.disconnect();
          }, 1500);
        } else if (timer) {
          clearTimeout(timer);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [aid]);
  return ref;
}

// Devise variable d'un projet à l'autre (USD, EUR...) contrairement à budget_eur/spend_eur qui sont toujours en
// euros : pas de formateur fixe possible, on construit celui qu'il faut à l'affichage. Notation compacte (« 11 M$ »)
// pour que les étiquettes tiennent sous des barres étroites.
function formatMoney(value: number, currency: string | null): string {
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: currency ?? "USD", maximumFractionDigits: 1, notation: "compact" }).format(value);
  } catch {
    return `${Math.round(value).toLocaleString("fr-FR")}${currency ? ` ${currency}` : ""}`;
  }
}

// Évolution des décaissements (08/10/2026, Datastore officiel IATI de Kevin) : chargée au clic, comme « AO
// similaires ». d-portal (le reste de la carte) ne donne qu'un instantané engagé/dépensé ; le Datastore expose
// chaque transaction datée, ce qui permet une vraie courbe — mais seulement pour les projets où le bailleur publie
// ce détail (environ 330 projets sur 453 le 08/10/2026, voir project_transactions). Décaissements (code 3)
// seulement, regroupés par année ; les engagements (code 2) restent résumés par la barre Budget/Dépensé plus haut.
function ProjectTransactions({ aid }: { aid: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ProjectTransaction[] | null>(null);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items === null) {
      try {
        setItems(await fetchProjectTransactions(aid));
      } catch {
        setFailed(true);
      }
    }
  }

  let years: Array<[string, number]> = [];
  let currency: string | null = null;
  if (items) {
    const byYear = new Map<string, number>();
    for (const t of items) {
      if (t.type_code !== "3") continue;
      currency = currency ?? t.currency;
      const year = t.date.slice(0, 4);
      byYear.set(year, (byYear.get(year) ?? 0) + t.value);
    }
    years = [...byYear.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }
  const max = Math.max(1, ...years.map(([, v]) => v));

  return (
    <div className="mx-4 border-t border-line sm:mx-5">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-2 py-2.5 text-sm font-bold text-ink-soft hover:text-lime">
        <TrendingUp className="h-4 w-4 text-lime" aria-hidden="true" />
        Voir l'évolution des décaissements
        <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="pb-3">
          {failed ? (
            <p className="text-sm text-ink-soft">Impossible de charger l'historique pour le moment.</p>
          ) : items === null ? (
            <p className="text-sm text-ink-soft">Recherche en cours…</p>
          ) : years.length === 0 ? (
            <p className="text-sm text-ink-soft">Ce bailleur ne publie pas de décaissements datés pour ce projet.</p>
          ) : (
            <>
              <div className="flex items-end gap-2">
                {years.map(([year, value]) => (
                  <div key={year} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="truncate text-[10px] font-semibold text-ink">{formatMoney(value, currency)}</span>
                    <div className="w-full rounded-t bg-lime" style={{ height: `${Math.max(4, (value / max) * 48)}px` }} />
                    <span className="text-[10px] text-ink-soft">{year}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink-soft">Décaissements déclarés par année par le bailleur, données officielles IATI.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Carte d'un projet, même style que les cartes AO (08/10/2026, demande de Kevin) : en-tête bailleur (avatar à
// initiales, pas de « Suivre » — pas de fiche suivable pour un bailleur), titre, résumé dépliable, repères
// (secteur + phase), frise + barre budget/dépensé (propres aux projets), puis la barre de stats.
function ProjectCard({ project }: { project: DevProject }) {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState(false); // traduction française automatique par défaut, texte d'origine à la demande
  const [saved, setSaved] = useState(project.saved ?? false);
  const ref = useProjectViewOnce(project.aid);
  const translated = !!project.title_fr;
  const shownTitle = translated && !original ? project.title_fr! : project.title;
  const shownDescription = translated && !original ? project.description_fr ?? project.description : project.description;
  const start = formatDate(project.start_at);
  const end = formatDate(project.end_at);
  const long = (shownDescription?.length ?? 0) > 220;
  const phase = projectPhase(project.start_at, project.end_at);
  const stats = project.stats;
  const avatar = autoAvatar(project.publisher);

  return (
    <article ref={ref} className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-center gap-3">
          <SourceAvatar
            source={{ accent_color: avatar.color, initials: avatar.initials, name: project.publisher, logo_url: project.buyer_logo_url }}
            size={40}
          />
          <div className="min-w-0 flex-1 leading-tight">
            {project.buyer_slug ? (
              <a href={`/acheteurs/${project.buyer_slug}`} className="block truncate text-[15px] font-bold text-ink hover:text-lime hover:underline">
                {project.publisher}
              </a>
            ) : (
              <p className="truncate text-[15px] font-bold text-ink">{project.publisher}</p>
            )}
          </div>
        </div>

        <h3 className="mt-3 !font-sans text-[17px] font-bold leading-snug text-ink sm:text-[19px]">{shownTitle}</h3>

        {shownDescription && (
          <div className="mt-2">
            <div className="relative">
              <p lang={translated && !original ? "fr" : undefined} className={`whitespace-pre-line text-[15px] leading-relaxed text-ink-soft ${open ? "" : "line-clamp-3"}`}>
                {shownDescription}
              </p>
              {!open && long && (
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  className="absolute bottom-0 right-0 cursor-pointer bg-gradient-to-l from-white from-75% to-transparent pl-10 text-[15px] font-bold leading-relaxed text-ink hover:text-lime"
                >
                  … Voir plus
                </button>
              )}
            </div>
            {open && long && (
              <button type="button" onClick={() => setOpen(false)} className="mt-1 cursor-pointer text-sm font-bold text-ink-soft hover:text-lime">
                Voir moins
              </button>
            )}
          </div>
        )}
        {translated && (
          <p className="mt-2 text-xs text-ink-soft">
            {original ? "Texte d'origine." : "Traduit automatiquement."}{" "}
            <button type="button" onClick={() => setOriginal(!original)} className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-lime">
              {original ? "Voir la traduction" : "Voir l'original"}
            </button>
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {project.sector && <Tag2 icon={Building2}>{project.sector}</Tag2>}
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${phase?.tone ?? "bg-lime/20 text-lime-deep"}`}>
            {phase?.label ?? STATUS_LABEL[project.status ?? "other"] ?? "Statut inconnu"}
          </span>
        </div>

        {phase ? (
          <>
            <Timeline start={project.start_at} end={project.end_at} phase={phase} />
            <p className="mt-1 text-sm text-ink-soft">
              {phase.hint} <span className="text-xs">(estimation d'après les dates)</span>
            </p>
          </>
        ) : (
          (start || end) && <p className="mt-3 text-sm text-ink-soft">Période : <span className="font-semibold text-ink">{start ?? "?"} → {end ?? "?"}</span></p>
        )}

        <div className="mt-2">
          {project.budget_eur ? (
            <>
              <p className="text-sm text-ink-soft">
                {/(global|mondial)/i.test(`${project.title} ${project.title_fr ?? ""}`) ? "Budget annoncé (programme mondial) : " : "Budget annoncé : "}
                <span className="font-semibold text-ink">{EUR.format(project.budget_eur)}</span>
              </p>
              {/* Instantané engagé/dépensé : d-portal (seul utilisé ici) ne fournit pas de décaissements datés, donc
                  pas de courbe possible avec ces deux chiffres seuls — juste une photo du jour. La courbe réelle,
                  quand elle existe, est plus bas dans « Voir l'évolution des décaissements » (Datastore IATI). */}
              {project.spend_eur != null && (
                <div className="mt-1.5">
                  <div className="h-2 rounded-full bg-[#e8ece4]">
                    <div
                      className="h-2 rounded-full bg-lime"
                      style={{ width: `${Math.max(2, Math.min(100, (project.spend_eur / project.budget_eur) * 100))}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">
                    {EUR.format(project.spend_eur)} déjà dépensés, soit {Math.round(Math.min(100, (project.spend_eur / project.budget_eur) * 100))} % du budget
                    <span className="text-ink-soft/70"> · photo du jour, pas une évolution dans le temps</span>
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-soft">Budget non publié</p>
          )}
        </div>
      </div>

      <ProjectTransactions aid={project.aid} />

      <div className="mx-4 mt-3 flex border-t border-line py-1 sm:mx-5">
        <ProjectViewsStat count={stats.views} />
        <ProjectSaveButton aid={project.aid} saved={saved} onChange={setSaved} count={stats.saves} />
        <ProjectShareButton aid={project.aid} url={project.url} title={shownTitle} count={stats.shares} />
        <ProjectOpenButton aid={project.aid} url={project.url} count={stats.opens} />
      </div>
    </article>
  );
}

export default function ProjetsPage({ query, firstName = null, prefSectors = [] }: { query?: string; firstName?: string | null; prefSectors?: string[] }) {
  const [own, setQ] = useState("");
  const q = query !== undefined ? query : own;
  const [publisher, setPublisher] = useState("");
  const [sector, setSector] = useState("");
  const [donorType, setDonorType] = useState(""); // 09/10/2026, menu « Type » : type de bailleur (DONOR_TYPES)
  const [tile, setTile] = useState(""); // "" | "upcoming" | "ongoing" (08/10/2026, même mécanique que les tuiles d'AOM Awards)
  // Tri (09/10/2026, demande de Kevin : « mêmes boutons de tri, même disposition et même design qu'Appels
  // d'offres ») : "auto" = automatique (Pertinence si un profil existe, sinon l'ordre par défaut), les trois
  // autres sont un choix explicite qui prime sur le profil.
  const [sort, setSort] = useState<"auto" | "budget" | "deadline" | "popular">("auto");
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
        // Profil : ne filtre plus, il classe en premier ce qui correspond au secteur suivi, comme le fil Appels
        // d'offres (08/10/2026, demande de Kevin) — seulement sans recherche texte (sinon les mots tapés priment)
        // et seulement si aucun tri explicite n'est choisi dans le menu « Trier » (09/10/2026).
        const fromProfile = !q.trim() && prefSectors.length > 0 && sort === "auto";
        const result = await fetchProjects({
          q: q.trim() || undefined,
          publisher: publisher || undefined,
          sector: sector || undefined,
          donorType: donorType || undefined,
          tile: tile || undefined,
          page: nextPage,
          sort: fromProfile ? "relevance" : sort === "auto" ? undefined : sort,
          // Toujours envoyé (pas seulement en mode relevance) : sert aussi au compteur de la tuile « Pour toi »,
          // qui doit rester juste même quand un autre tri est choisi dans le menu « Trier » (09/10/2026).
          prefSectors: prefSectors.length > 0 ? prefSectors : undefined,
        });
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
    [q, publisher, sector, donorType, tile, sort, prefSectors]
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(1), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const total = data?.pagination.total ?? 0;
  const hasMore = items.length < total;
  const moreRef = useRef<HTMLDivElement>(null);

  // Fil continu (08/10/2026, demande de Kevin : « les cartes projets doivent s'afficher de façon illimitée »),
  // même mécanique que la page d'une source : la page suivante se charge en approchant de la fin de la liste.
  useEffect(() => {
    const node = moreRef.current;
    if (!node || loading || error || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load(page + 1);
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [load, loading, error, hasMore, page]);

  const stats = data?.stats;
  // Salutation et phrase écrites d'avance, comme sur AOM Awards (08/10/2026, demande de Kevin : même carte d'accueil).
  const hour = new Date().getHours();
  const title = cardTitle(firstName, hour);
  const sentence = buildProjectsSentence({ firstName, hour, total: stats?.total ?? total, upcoming: stats?.upcoming ?? 0, ongoing: stats?.ongoing ?? 0 });

  // Séparateur « Tu as vu tout ce qui correspond à ton profil » (08/10/2026, demande de Kevin : même mécanisme que
  // le fil Appels d'offres) : même condition que l'envoi de sort=relevance dans load() ci-dessus.
  const fromProfileSort = !q.trim() && prefSectors.length > 0 && sort === "auto";
  const firstOutsideProfile = fromProfileSort ? items.findIndex((p) => !p.sector || !prefSectors.includes(p.sector)) : -1;

  return (
    <div className="pb-6">
      <div className={HERO_SECTION}>
        <div className="px-4 pb-3 pt-4 sm:px-5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft">
            <Rocket className="h-4 w-4 text-lime" aria-hidden="true" /> AOM Projets
          </p>
          <h1 className="mt-1 font-head text-[28px] font-bold leading-tight text-ink">{title}</h1>
          <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-ink-soft" aria-live="polite">{sentence}</p>
        </div>
        <div className="px-4 pb-4 sm:px-5">
          <HeroTiles
            tiles={[
              // « Pour toi » (09/10/2026, demande de Kevin, même tuile que le fil Appels d'offres) : affiche le
              // nombre de projets dont le secteur correspond au profil (personnel/Entreprise), et ramène au tri
              // Pertinence (le fil liste d'abord ces projets, puis le séparateur, puis les autres — voir plus bas).
              {
                key: "pourToi",
                icon: Target,
                value: stats?.profileMatch,
                label: "pour toi",
                short: "pour toi",
                active: tile === "" && sort === "auto",
                urgent: false,
                onClick: () => {
                  setTile("");
                  setSort("auto");
                },
              },
              { key: "ongoing", icon: TrendingUp, value: stats?.ongoing, label: "déjà en cours", short: "en cours", active: tile === "ongoing", urgent: false, onClick: () => setTile(tile === "ongoing" ? "" : "ongoing") },
              { key: "upcoming", icon: CalendarClock, value: stats?.upcoming, label: "pas encore démarrés", short: "à venir", active: tile === "upcoming", urgent: false, onClick: () => setTile(tile === "upcoming" ? "" : "upcoming") },
            ]}
          />
        </div>
        {data && data.sectors.length > 0 && (
          <div className="px-4 pb-4 sm:px-5">
            <p className="text-sm font-bold text-ink">Où va le financement <span className="font-normal text-ink-soft">· nombre de projets par secteur</span></p>
            <SectorPills sector={sector} setSector={setSector} counts={data.sectors} />
          </div>
        )}
      </div>

      {/* Recherche et organisme sous la carte, comme AOM Awards (08/10/2026) : le secteur se choisit déjà dans la
          carte (barres ci-dessus), donc pas de deuxième sélecteur « Secteur » redondant ici. */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        {query === undefined && (
          <label className="relative flex-1">
            <span className="sr-only">Rechercher un projet</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
            <input
              type="search"
              value={own}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Rechercher un projet (santé, eau, route, éducation…)"
              className="h-11 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-[15px] text-ink focus:outline-2 focus:outline-lime"
            />
          </label>
        )}
        <div className="sm:w-64">
          <Dropdown
            label="Organisations"
            placeholder="Toutes les organisations"
            clearLabel="Toutes les organisations"
            value={publisher}
            onChange={setPublisher}
            options={(data?.publishers ?? []).map((p) => ({ value: p.ref, label: `${p.name} (${p.n})` }))}
          />
        </div>
        {/* Type (09/10/2026, demande de Kevin : « comment appliquer le Type ? ») : un projet IATI n'a pas de type
            de marché, donc ce menu classe par type de bailleur (Agence ONU / UE / bilatéral / banque de
            développement / fonds vertical) plutôt que de reprendre à vide le Type d'Appels d'offres. */}
        <div className="sm:w-56">
          <Dropdown
            label="Type"
            placeholder="Tous les types"
            clearLabel="Tous les types"
            value={donorType}
            onChange={setDonorType}
            options={DONOR_TYPES}
          />
        </div>
        {/* Trier (09/10/2026, demande de Kevin : « même disposition et même design » que le menu Trier d'Appels
            d'offres, FilterBar.tsx) : étiquette « Trier » + Dropdown variant="plain" aligné à droite, pas un bouton
            encadré pleine largeur. Pertinence n'apparaît que si un profil existe (secteurs suivis) ; pas de
            « Plus récents » (aucune date de fraîcheur fiable pour un projet, voir le commentaire plus haut). */}
        <div className="flex items-center gap-1 sm:ml-auto">
          <span className="text-sm font-semibold text-ink-soft">Trier</span>
          <Dropdown
            label="Trier par"
            placeholder={prefSectors.length > 0 ? "Pertinence" : "Budget décroissant"}
            variant="plain"
            align="right"
            value={sort}
            onChange={(v) => setSort((v || "auto") as typeof sort)}
            options={[
              ...(prefSectors.length > 0 ? [{ value: "auto", label: "Pertinence" }] : []),
              { value: "budget", label: "Budget décroissant" },
              { value: "deadline", label: "Fin proche" },
              { value: "popular", label: "Populaires" },
            ]}
          />
        </div>
      </div>
      {data && <p className="mt-3 text-sm font-semibold text-ink-soft">{total} projet{total > 1 ? "s" : ""}</p>}

      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les projets. Réessaie dans un instant.</p>}
      <div className="mt-4 space-y-3">
        {items.map((project, index) => (
          <Fragment key={project.aid}>
            {index === firstOutsideProfile && index > 0 && (
              <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-center" role="separator">
                <p className="text-sm font-bold text-ink">Tu as vu tout ce qui correspond à ton profil</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Voici les autres projets, hors de tes secteurs suivis.</p>
              </div>
            )}
            <ProjectCard project={project} />
          </Fragment>
        ))}
      </div>
      {loading && items.length === 0 && (
        <div className="flex justify-center py-10">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
      {!loading && !error && items.length === 0 && (
        <p className="mt-6 rounded-xl border border-dashed border-line bg-white p-6 text-center text-ink-soft">
          Aucun projet pour cette recherche. Les projets sont mis à jour chaque jour.
        </p>
      )}
      {loading && items.length > 0 && (
        <div className="flex justify-center py-6">
          <LoaderCircle className="h-6 w-6 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}
      {hasMore && !error && <div ref={moreRef} className="h-px" aria-hidden="true" />}
      <p className="mt-6 text-xs leading-relaxed text-ink-soft">
        Source : données ouvertes publiées par chaque organisme selon le standard IATI (International Aid Transparency Initiative), lues via d-portal.org. Les montants sont
        indicatifs (convertis en euros) et peuvent couvrir un programme mondial, pas seulement la Guinée. Les phases sont estimées d'après les dates de début et de fin.
        Vérifie toujours sur la fiche d'origine.
      </p>
    </div>
  );
}
