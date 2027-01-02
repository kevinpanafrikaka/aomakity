import { CardIcon } from "../components/icons/CardIcon";
import RotatingWord from "../components/landing/RotatingWord";
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bell, FileUp, LoaderCircle, Search, X } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import PublicTenderRow from "../components/landing/PublicTenderRow";
import Footer from "../components/Footer";
import ClosingSoon from "../components/landing/ClosingSoon";
import { SourceAvatar } from "../components/SourceBadge";
import { useSignedIn } from "../hooks/useSignedIn";
import { fetchSectors, fetchSources, fetchTenders, parseIssuerCard, type SourceProfile, type TenderCard } from "../lib/api";
import { MARKET_TYPES, REGIONS } from "../lib/profileOptions";
import { appHref, siteHref } from "../lib/urls";

// Page publique « Appels d'offres » (26/12/2026, décision de Kevin : lecture entièrement gratuite, sans compte).
// Seulement les AO en cours ; la fiche de chaque AO reste sur l'app (pas de doublon ici).
// Les filtres sont dans l'adresse (?q=, ?secteur=, ?region=, ?type=, ?tri=) : un lien partagé garde la recherche,
// et la recherche de l'accueil arrive ici déjà remplie.

const PAGE_SIZE = 20;
const CTA_AFTER = 10;

type Sort = "recent" | "deadline";

const SHORT_SECTOR: Record<string, string> = {
  "ONG & Coopération internationale": "ONG & Coopération",
};

function readParams() {
  const p = new URLSearchParams(window.location.search);
  const tri = p.get("tri");
  return {
    q: p.get("q") ?? "",
    sector: p.get("secteur"),
    region: p.get("region") ?? "",
    type: p.get("type") ?? "",
    sort: (tri === "cloture" ? "deadline" : "recent") as Sort,
  };
}

const QUICK_WORDS = ["Consultant", "Travaux", "Fournitures", "Informatique", "Formation"];

export default function AppelsOffresPage() {
  const signedIn = useSignedIn();
  const initial = useMemo(readParams, []);
  const [draft, setDraft] = useState(initial.q);
  const [query, setQuery] = useState(initial.q);
  const [sector, setSector] = useState<string | null>(initial.sector);
  const [region, setRegion] = useState(initial.region);
  const [type, setType] = useState(initial.type);
  const [sort, setSort] = useState<Sort>(initial.sort);
  const [filtersOpen, setFiltersOpen] = useState(Boolean(initial.region || initial.type));

  const [sectors, setSectors] = useState<string[]>([]);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const [openTotal, setOpenTotal] = useState<number | null>(null);
  const [closingSoon, setClosingSoon] = useState<TenderCard[]>([]);
  const [weekCount, setWeekCount] = useState<number | null>(null);
  const [newCount, setNewCount] = useState<number | null>(null);
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);
  const listRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = "Appels d'offres en cours en Guinée · AOMakity";
    fetchSectors().then(setSectors).catch(() => undefined);
    fetchSources().then(setSources).catch(() => undefined);
    fetchTenders(1, 1).then((p) => setOpenTotal(p.total)).catch(() => undefined);
    fetchTenders(1, 1, undefined, undefined, { deadlineWithin: 7 }).then((p) => setWeekCount(p.total)).catch(() => undefined);
    fetchTenders(1, 1, undefined, undefined, { publishedWithin: 7 }).then((p) => setNewCount(p.total)).catch(() => undefined);
    // Les 3 AO dont la date limite est la plus proche (tous secteurs), pour l'encart du haut.
    fetchTenders(1, 6, undefined, undefined, { sort: "deadline" })
      .then((p) => setClosingSoon(p.tenders.filter((t) => t.deadline_at && !parseIssuerCard(t.issuer_card)?.demo).slice(0, 3)))
      .catch(() => undefined);
  }, []);

  const filters = useMemo(
    () => ({ sectors: sector ? [sector] : [], regions: region ? [region] : [], marketTypes: type ? [type] : [] }),
    [sector, region, type]
  );

  // Les filtres vont dans l'adresse sans recharger la page.
  useEffect(() => {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (sector) p.set("secteur", sector);
    if (region) p.set("region", region);
    if (type) p.set("type", type);
    if (sort === "deadline") p.set("tri", "cloture");
    const next = `${window.location.pathname}${p.toString() ? `?${p}` : ""}`;
    window.history.replaceState(null, "", next);
  }, [query, sector, region, type, sort]);

  // Première page, rechargée à chaque changement de recherche ou de filtre. Une réponse périmée est ignorée.
  useEffect(() => {
    const id = ++seq.current;
    setTenders(null);
    setError(false);
    setPage(1);
    fetchTenders(1, PAGE_SIZE, filters, undefined, { q: query || undefined, sort })
      .then((res) => {
        if (id !== seq.current) return;
        setTenders(res.tenders);
        setTotal(res.total);
      })
      .catch(() => id === seq.current && setError(true));
  }, [filters, query, sort]);

  const loadMore = () => {
    const id = seq.current;
    const next = page + 1;
    setLoadingMore(true);
    fetchTenders(next, PAGE_SIZE, filters, undefined, { q: query || undefined, sort })
      .then((res) => {
        if (id !== seq.current) return;
        setTenders((cur) => {
          const seen = new Set((cur ?? []).map((t) => t.id));
          return [...(cur ?? []), ...res.tenders.filter((t) => !seen.has(t.id))];
        });
        setPage(next);
      })
      .catch(() => undefined)
      .finally(() => setLoadingMore(false));
  };

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const activeCount = (sector ? 1 : 0) + (region ? 1 : 0) + (type ? 1 : 0) + (query ? 1 : 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQuery(draft.trim());
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const quickSearch = (word: string) => {
    setDraft(word);
    setQuery(word);
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const clearAll = () => {
    setDraft("");
    setQuery("");
    setSector(null);
    setRegion("");
    setType("");
  };

  const signupHref = appHref(signedIn ? "/app" : "/inscription");
  const remaining = total !== null && tenders ? Math.max(0, total - tenders.length) : 0;
  const selectClass =
    "w-full cursor-pointer rounded-lg border border-line bg-white px-3 py-2.5 text-[15px] text-ink outline-none focus-visible:border-ink";

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <PublicNav overDark />

      <main>
        <section aria-labelledby="ao-title" className="bg-darker pb-24 pt-12 sm:pt-16">
          <div className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 sm:px-6 lg:px-10 xl:grid-cols-[minmax(0,1fr)_500px] 2xl:px-14">
            <div>
            <h1 id="ao-title" aria-label="Les appels d'offres en cours" className="font-head text-[clamp(2rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white">
              Les <RotatingWord className="italic text-lime-2" /> en cours
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/75">
              {openTotal !== null ? (
                <>
                  <strong className="font-semibold text-white">{openTotal.toLocaleString("fr-FR")}</strong> avis encore ouverts en
                  Guinée, résumés par l'IA. Lecture libre, sans compte.
                </>
              ) : (
                "Les avis encore ouverts en Guinée, résumés par l'IA. Lecture libre, sans compte."
              )}
            </p>

            <form onSubmit={submit} role="search" className="mt-7 flex max-w-2xl gap-2 rounded-xl bg-white p-2 shadow-xl">
              <label htmlFor="ao-search" className="sr-only">
                Rechercher un appel d'offres
              </label>
              <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
                <CardIcon name="loupe" className="h-5 w-5" />
                <input
                  id="ao-search"
                  type="search"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Mot-clé, secteur ou émetteur"
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-ink outline-none placeholder:text-ink-soft/70"
                />
              </div>
              <button
                type="submit"
                aria-label="Rechercher"
                className="flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-lime px-3.5 py-2.5 font-semibold text-ink hover:bg-lime-2 min-[400px]:px-4 sm:px-6"
              >
                <Search className="h-5 w-5 min-[400px]:hidden" aria-hidden="true" />
                <span className="hidden min-[400px]:inline">Rechercher</span>
              </button>
            </form>

            {/* Recherches rapides : un clic lance la recherche. */}
            <div className="mt-4 flex max-w-2xl flex-wrap items-center gap-2 text-sm">
              <span className="text-white/55">Essaie :</span>
              {QUICK_WORDS.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => quickSearch(w)}
                  className="min-h-9 cursor-pointer rounded-full border border-white/15 bg-white/[0.06] px-3.5 font-medium text-white/85 transition hover:border-lime-2 hover:text-white"
                >
                  {w}
                </button>
              ))}
            </div>

            {/* Chiffres du jour, lus en direct. */}
            <dl className="mt-6 grid max-w-2xl grid-cols-3 gap-2 sm:mt-8 sm:gap-3">
              {[
                { n: weekCount, label: "clôturent sous 7 jours", hint: "à ne pas rater", hot: true },
                { n: newCount, label: "publiés cette semaine", hint: "nouveaux avis" },
                { n: sources.length || null, label: "sources suivies", hint: "lues chaque jour" },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-3 sm:px-4 sm:py-4">
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <span className={`block font-head text-2xl font-bold sm:text-3xl ${s.hot ? "text-amber-200" : "text-white"}`}>
                      {s.n === null ? "—" : s.n.toLocaleString("fr-FR")}
                    </span>
                    <span className="mt-1 block text-[13px] font-semibold leading-snug text-white/85 sm:text-sm">{s.label}</span>
                    <span className="hidden text-xs text-white/50 sm:block">{s.hint}</span>
                  </dd>
                </div>
              ))}
            </dl>

            <ClosingSoon
              compact
              tenders={closingSoon}
              sources={sourceById}
              onSeeAll={() => {
                setSort("deadline");
                listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />

            <p className="mt-6 hidden items-center gap-2 text-sm text-white/60 sm:flex">
              <span className="flex -space-x-1.5">
                {sources.filter((x) => x.logo_url).slice(0, 5).map((x) => (
                  <span key={x.id} className="rounded-full ring-2 ring-darker">
                    <SourceAvatar source={x} size={24} />
                  </span>
                ))}
              </span>
              Sites officiels, presse, bailleurs et organisations internationales.
            </p>
            </div>

            {/* Ordinateur : les AO qui se terminent le plus tôt (décision de Kevin, 26/12/2026). */}
            <ClosingSoon
              tenders={closingSoon}
              sources={sourceById}
              onSeeAll={() => {
                setSort("deadline");
                listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          </div>
        </section>

        <div className="relative mx-auto -mt-14 grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-6 px-5 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-10 2xl:px-14">
          <section
            ref={listRef}
            aria-labelledby="list-title"
            className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="list-title" className="font-head text-2xl font-bold text-ink">
                {total === null ? "Résultats" : `${total.toLocaleString("fr-FR")} appel${total > 1 ? "s" : ""} d'offres`}
                {query && <span className="font-normal text-ink-soft"> pour « {query} »</span>}
              </h2>
              <div className="flex items-center gap-2">
                <label htmlFor="ao-sort" className="sr-only">
                  Trier
                </label>
                <select
                  id="ao-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                  className="cursor-pointer rounded-lg border border-line bg-white px-3 py-2 text-sm font-semibold text-ink"
                >
                  <option value="recent">Plus récents</option>
                  <option value="deadline">Clôture proche</option>
                </select>
                <button
                  type="button"
                  aria-expanded={filtersOpen}
                  aria-controls="ao-filters"
                  onClick={() => setFiltersOpen((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:border-ink-soft"
                >
                  <CardIcon name="filtres" className="h-5 w-5" />
                  Filtres
                  {(region || type) && (
                    <span className="rounded-full bg-ink px-1.5 text-xs text-white">{(region ? 1 : 0) + (type ? 1 : 0)}</span>
                  )}
                </button>
              </div>
            </div>

            {filtersOpen && (
              <div id="ao-filters" className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-surface p-3 sm:grid-cols-2 lg:max-w-xl">
                <div>
                  <label htmlFor="ao-region" className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink-soft">
                    Région
                  </label>
                  <select id="ao-region" value={region} onChange={(e) => setRegion(e.target.value)} className={selectClass}>
                    <option value="">Toutes les régions</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ao-type" className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink-soft">
                    Type de marché
                  </label>
                  <select id="ao-type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
                    <option value="">Tous les types</option>
                    {MARKET_TYPES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {sectors.length > 0 && (
              <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 lg:gap-1.5" role="group" aria-label="Filtrer par secteur">
                {[null, ...sectors].map((value) => {
                  const active = sector === value;
                  return (
                    <button
                      key={value ?? "all"}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSector(value)}
                      className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-2 text-sm font-semibold lg:px-3 lg:py-1 lg:text-[13px] ${
                        active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft hover:border-ink-soft hover:text-ink"
                      }`}
                    >
                      {value ? (SHORT_SECTOR[value] ?? value) : "Tous"}
                    </button>
                  );
                })}
              </div>
            )}

            {activeCount > 0 && (
              <button type="button" onClick={clearAll} className="mt-2 inline-flex min-h-10 cursor-pointer items-center gap-1 text-sm font-semibold text-lime-deep hover:underline">
                <X className="h-4 w-4" aria-hidden="true" />
                Effacer la recherche et les filtres
              </button>
            )}

            <div className="mt-5" aria-live="polite">
              {error ? (
                <p className="rounded-xl bg-surface p-6 text-center text-ink-soft">Impossible de charger les appels d'offres pour le moment.</p>
              ) : tenders === null ? (
                <div className="flex justify-center py-16">
                  <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
                </div>
              ) : tenders.length === 0 ? (
                <div className="rounded-xl bg-surface p-8 text-center">
                  <p className="font-semibold text-ink">Aucun appel d'offres en cours ne correspond.</p>
                  <p className="mt-1 text-sm text-ink-soft">Essaie un autre mot-clé ou retire un filtre.</p>
                  {activeCount > 0 && (
                    <button type="button" onClick={clearAll} className="mt-4 cursor-pointer rounded bg-ink px-5 py-2.5 font-semibold text-white hover:bg-dark">
                      Effacer les filtres
                    </button>
                  )}
                </div>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  {tenders.map((tender, i) => (
                    <Fragment key={tender.id}>
                      <PublicTenderRow tender={tender} source={sourceById.get(tender.source)} />
                      {i === CTA_AFTER - 1 && tenders.length > CTA_AFTER && (
                        <li className="flex flex-col gap-4 rounded-xl bg-darker lg:hidden p-5 text-white sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-lime-2">
                              <Bell className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <div>
                              <p className="font-head text-lg font-bold">Reçois ces appels d'offres par email</p>
                              <p className="text-[15px] text-white/75">Choisis tes secteurs et tes régions, on te prévient chaque jour.</p>
                            </div>
                          </div>
                          <a href={signupHref} className="inline-flex shrink-0 items-center justify-center gap-2 rounded bg-lime px-5 py-3 font-semibold text-ink hover:bg-lime-2">
                            {signedIn ? "Ouvrir mon espace" : "Créer un compte gratuit"}
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </a>
                        </li>
                      )}
                    </Fragment>
                  ))}
                </ul>
              )}
            </div>

            {tenders && remaining > 0 && (
              <div className="mt-6 flex justify-center border-t border-line pt-5">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="inline-flex cursor-pointer items-center gap-2 rounded bg-ink px-6 py-3 font-semibold text-white hover:bg-dark disabled:opacity-60"
                >
                  {loadingMore && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Voir {Math.min(PAGE_SIZE, remaining)} de plus ({remaining} restant{remaining > 1 ? "s" : ""})
                </button>
              </div>
            )}
          </section>

          {/* Ordinateur : deux encarts à droite, qui restent visibles en faisant défiler. */}
          <aside className="hidden content-start gap-6 lg:sticky lg:top-24 lg:grid">
            <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime/15 text-lime-deep">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-head text-xl font-bold leading-tight text-ink">Reçois ces appels d'offres par email</h2>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">
                Choisis tes secteurs et tes régions : on te prévient chaque jour, sans que tu aies à revenir chercher.
              </p>
              <a href={signupHref} className="mt-5 flex items-center justify-center gap-2 rounded bg-lime px-5 py-3 font-semibold text-ink hover:bg-lime-2">
                {signedIn ? "Ouvrir mon espace" : "Créer un compte gratuit"}
              </a>
            </div>
            <div className="rounded-2xl bg-darker p-6 text-white shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-lime-2">
                  <FileUp className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-head text-xl font-bold leading-tight">Vous publiez un appel d'offres&nbsp;?</h2>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-white/75">
                Diffusez-le ici, auprès des entreprises qui suivent votre secteur.
              </p>
              <a href={siteHref("/publier")} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-lime-2 hover:underline">
                Publier un AO
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
