import { CardIcon } from "../components/icons/CardIcon";
import RotatingWord from "../components/landing/RotatingWord";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Bell, FileUp, LoaderCircle, Search, Sparkles, X } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import PublicTenderRow from "../components/landing/PublicTenderRow";
import HeroVisual from "../components/landing/HeroVisual";
import Footer from "../components/Footer";
import { SourceAvatar } from "../components/SourceBadge";
import { useSignedIn } from "../hooks/useSignedIn";
import { fetchSectors, fetchSources, fetchTenders, parseIssuerCard, type SourceProfile, type TenderCard } from "../lib/api";
import { appHref, siteHref } from "../lib/urls";

// Accueil public refait le 25/12/2026 (décision de Kevin : plus de pile de sections sous le hero).
// Le produit sert de vitrine : sous le hero, le vrai fil des derniers AO, filtrable sur place.
// Tarifs, présentation et FAQ vivent sur leurs propres pages (/tarifs, /a-propos, /publier).

const FEED_SIZE = 8;

// Libellés courts des pastilles de secteur (le secteur complet reste envoyé à l'API).
const SHORT_SECTOR: Record<string, string> = {
  "ONG & Coopération internationale": "ONG & Coopération",
};

export default function LandingPage() {
  const signedIn = useSignedIn();
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState<string | null>(null);
  const [sectors, setSectors] = useState<string[]>([]);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [heroTenders, setHeroTenders] = useState<TenderCard[]>([]);
  const [error, setError] = useState(false);
  const feedRef = useRef<HTMLElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    fetchSectors().then(setSectors).catch(() => undefined);
    fetchSources().then(setSources).catch(() => undefined);
  }, []);

  // Fil : rechargé à chaque recherche ou changement de secteur. Une réponse périmée est ignorée.
  useEffect(() => {
    const id = ++seq.current;
    setTenders(null);
    setError(false);
    fetchTenders(1, FEED_SIZE, sector ? { sectors: [sector], regions: [], marketTypes: [] } : undefined, undefined, {
      q: query || undefined,
      sort: "recent",
    })
      .then((page) => {
        if (id !== seq.current) return;
        setTenders(page.tenders);
        if (!query && !sector)
          setHeroTenders((current) => {
            if (current.length > 0) return current;
            // Petites cartes sans place pour la mention « Démonstration » : seulement de vrais appels d'offres.
            const real = page.tenders.filter((t) => !parseIssuerCard(t.issuer_card)?.demo);
            const withSummary = real.filter((t) => t.summary || t.summary_details);
            return (withSummary.length > 0 ? withSummary : real).slice(0, 3);
          });
        setTotal(page.total);
      })
      .catch(() => id === seq.current && setError(true));
  }, [query, sector]);

  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const topSources = useMemo(
    () => [...sources].sort((a, b) => b.tender_count - a.tender_count).slice(0, 8),
    [sources]
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQuery(draft.trim());
    feedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const clearSearch = () => {
    setDraft("");
    setQuery("");
  };

  const allHref = siteHref(`/appels-d-offres${query || sector ? `?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(sector ? { secteur: sector } : {}) })}` : ""}`);
  const signupHref = appHref(signedIn ? "/app" : "/inscription");

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <PublicNav overDark />

      <main>
        {/* Hero : titre, recherche, chiffres en direct. Fond uni sombre, sans photo (plus léger, plus net). */}
        <section aria-labelledby="landing-title" className="relative overflow-hidden bg-darker pb-24 pt-14 sm:pt-20 lg:pb-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full border border-white/5"
            style={{ boxShadow: "0 0 0 60px rgba(124,179,66,0.04), 0 0 0 140px rgba(124,179,66,0.03)" }}
          />
          <div className="relative mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] items-center gap-12 px-5 sm:px-6 xl:grid-cols-[minmax(0,1fr)_480px] 2xl:grid-cols-[minmax(0,1fr)_560px] lg:px-10 2xl:px-14">
            <div className="max-w-3xl">

              <h1
                id="landing-title"
                aria-label="Tous les appels d'offres de Guinée, au même endroit."
                className="font-head text-[clamp(2rem,4.4vw,4rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white"
              >
                <span aria-hidden="true">Tous les </span>
                <RotatingWord className="text-[0.88em] italic text-lime-2 sm:text-[1em]" />
                <span aria-hidden="true"> de Guinée, au même endroit.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/75">
                Marchés publics, ONG, bailleurs, entreprises minières : nous les collectons, l'IA les résume, et tu reçois ceux
                qui te concernent.
              </p>

              <HeroVisual tenders={heroTenders} sourceById={sourceById} inline />

              <form onSubmit={submit} role="search" className="mt-8 flex max-w-2xl gap-2 rounded-xl bg-white p-2 shadow-xl">
                <label htmlFor="landing-search" className="sr-only">
                  Rechercher un appel d'offres
                </label>
                <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
                  <CardIcon name="loupe" className="h-5 w-5" />
                  <input
                    id="landing-search"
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
            </div>
            <HeroVisual tenders={heroTenders} sourceById={sourceById} />
          </div>
        </section>

        {/* Le fil (colonne principale) et deux encarts (colonne de droite, sous le fil sur téléphone). */}
        <div className="relative mx-auto -mt-14 grid max-w-[1600px] grid-cols-[minmax(0,1fr)] gap-6 px-5 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-10 2xl:px-14">
          <section ref={feedRef} aria-labelledby="feed-title" className="scroll-mt-24 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="feed-title" className="font-head text-2xl font-bold text-ink">
                {query ? `Résultats pour « ${query} »` : "Publiés récemment"}
              </h2>
              {total !== null && tenders && (
                <span className="text-sm text-ink-soft">
                  {total} appel{total > 1 ? "s" : ""} d'offres
                </span>
              )}
            </div>

            {query && (
              <button type="button" onClick={clearSearch} className="mt-2 inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-lime-deep hover:underline">
                <X className="h-4 w-4" aria-hidden="true" />
                Effacer la recherche
              </button>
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

            <div className="mt-5" aria-live="polite">
              {error ? (
                <p className="rounded-xl bg-surface p-6 text-center text-ink-soft">Impossible de charger les appels d'offres pour le moment.</p>
              ) : tenders === null ? (
                <div className="flex justify-center py-16">
                  <LoaderCircle className="h-7 w-7 animate-spin text-lime" aria-label="Chargement" />
                </div>
              ) : tenders.length === 0 ? (
                <p className="rounded-xl bg-surface p-6 text-center text-ink-soft">Aucun appel d'offres en cours ne correspond.</p>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  {tenders.map((tender) => (
                    <PublicTenderRow key={tender.id} tender={tender} source={sourceById.get(tender.source)} />
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6 flex flex-col items-stretch gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-soft">
                {total !== null && total > FEED_SIZE ? `Encore ${total - FEED_SIZE} à découvrir.` : "De nouveaux appels d'offres arrivent chaque jour."}
              </p>
              <a href={allHref} className="inline-flex items-center justify-center gap-2 rounded bg-ink px-5 py-3 font-semibold text-white hover:bg-dark">
                Voir tous les appels d'offres
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </section>

          <aside className="grid content-start gap-6 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lime/15 text-lime-deep">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-head text-xl font-bold leading-tight text-ink">Ne rate plus aucun appel d'offres</h2>
              </div>
              <ul className="mt-3 space-y-2 text-[15px] text-ink-soft">
                <li className="flex gap-2">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden="true" />
                  Chaque avis résumé par l'IA en quelques lignes
                </li>
                <li className="flex gap-2">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden="true" />
                  Un rapport quotidien des AO de ton secteur, avec le forfait Nakry
                </li>
              </ul>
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
                Touchez directement les entreprises qui suivent votre secteur. Votre avis est mis en ligne, résumé et envoyé
                aux bons destinataires dès sa publication. Vous ne payez que la durée de diffusion.
              </p>
              <a href={siteHref("/publier")} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-lime-2 hover:underline">
                Publier un AO
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            {topSources.length > 0 && (
              <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
                <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">Nos sources</h2>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {topSources.map((source) => (
                    <li key={source.id} title={source.name}>
                      <a href={appHref(`/sources/${source.slug}`)} aria-label={source.name}>
                        <SourceAvatar source={source} size={40} />
                      </a>
                    </li>
                  ))}
                </ul>
                <a href={appHref("/sources")} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-lime-deep hover:underline">
                  Voir les {sources.length} sources
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>
            )}
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
