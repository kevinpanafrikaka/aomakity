import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle, LogOut, Sparkles, X } from "lucide-react";
import TenderItem from "../components/TenderItem";
import { SourceAvatar } from "../components/SourceBadge";
import {
  fetchFavorites,
  fetchFollowedSlugs,
  fetchMyProfile,
  fetchSources,
  fetchTenders,
  logoutUser,
  type MyProfile,
  type SourceProfile,
  type TenderCard,
} from "../lib/api";

// Espace connecté minimal (première version) : « Pour toi » (appels d'offres qui correspondent au profil) et
// « Tous les appels d'offres ». Les liens ouvrent l'annonce d'origine.

const PAGE_SIZE = 10;
type Tab = "pour-toi" | "tous" | "mes-sources" | "enregistres";

export default function AppPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [tab, setTab] = useState<Tab>("pour-toi");
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerOpen, setBannerOpen] = useState(true);
  const [sources, setSources] = useState<SourceProfile[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);

  useEffect(() => {
    fetchSources().then(setSources).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (!profile) navigate("/inscription", { replace: true });
        else if (!profile.profileCompleted) navigate("/profil", { replace: true });
        else setMe(profile);
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de charger ton espace. Vérifie ta connexion et réessaie.");
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const load = useCallback(
    async (nextPage: number, replace: boolean) => {
      if (!me) return;
      setLoading(true);
      setError(null);
      try {
        if (tab === "enregistres") {
          const saved = (await fetchFavorites()) ?? [];
          setTenders(saved);
          setTotal(saved.length);
          setPage(1);
          return;
        }
        if (tab === "mes-sources") {
          const followed = await fetchFollowedSlugs();
          if (followed.length === 0) {
            setTenders([]);
            setTotal(0);
            setPage(1);
            return;
          }
          const result = await fetchTenders(nextPage, PAGE_SIZE, undefined, sourceFilter ? [sourceFilter] : followed);
          setTenders((current) => (replace ? result.tenders : [...current, ...result.tenders]));
          setTotal(result.total);
          setPage(nextPage);
          return;
        }
        const result = await fetchTenders(
          nextPage,
          PAGE_SIZE,
          tab === "pour-toi" ? { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes } : undefined,
          sourceFilter ? [sourceFilter] : undefined
        );
        setTenders((current) => (replace ? result.tenders : [...current, ...result.tenders]));
        setTotal(result.total);
        setPage(nextPage);
      } catch {
        setError("Impossible de charger les appels d'offres. Réessaie dans un instant.");
      } finally {
        setLoading(false);
      }
    },
    [me, tab, sourceFilter]
  );

  useEffect(() => {
    void load(1, true);
  }, [load]);

  async function handleLogout() {
    await logoutUser().catch(() => undefined);
    navigate("/", { replace: true });
  }

  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        {error ? (
          <p role="alert" className="px-6 text-center text-ink-soft">{error}</p>
        ) : (
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        )}
      </div>
    );
  }

  const hasMore = tenders.length < total;

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <div className="flex items-center gap-3">
            <a
              href="/compte"
              className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
            >
              Mon abonnement
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Se déconnecter
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8">
        {me.plan === "free" && bannerOpen && (
          <div className="relative mb-8 overflow-hidden rounded-xl bg-darker p-5 pr-12 text-white sm:p-6 sm:pr-14">
            <div className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-lime/20 blur-2xl" aria-hidden="true" />
            <p className="relative flex items-center gap-2 font-head text-lg font-bold">
              <Sparkles className="h-5 w-5 text-lime" aria-hidden="true" />
              Tes alertes sont désactivées
            </p>
            <p className="relative mt-1.5 text-[15px] text-white/75">
              Passe en Pro pour être prévenu chaque jour des appels d'offres qui te correspondent, sans avoir à chercher.
            </p>
            <a
              href="/abonnement?plan=pro"
              className="relative mt-4 inline-flex min-h-11 items-center rounded bg-lime px-5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97]"
            >
              Voir Pro
            </a>
            <button
              type="button"
              onClick={() => setBannerOpen(false)}
              aria-label="Fermer"
              className="absolute right-2 top-2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        <h1 className="font-head text-3xl font-bold text-ink">
          {me.firstName ? `Bonjour ${me.firstName}` : "Bonjour"}
        </h1>
        <p className="mt-1.5 text-ink-soft">
          {tab === "pour-toi" && "Les appels d'offres actifs qui correspondent à ton profil."}
          {tab === "tous" && "Tous les appels d'offres actifs collectés par AOMakity."}
          {tab === "mes-sources" && "Les appels d'offres des sources que tu suis."}
          {tab === "enregistres" && "Les appels d'offres que tu as enregistrés."}
        </p>

        <div role="tablist" aria-label="Affichage" className="mt-6 flex max-w-full overflow-x-auto rounded-lg bg-line p-1 sm:inline-flex">
          {(
            [
              ["pour-toi", "Pour toi"],
              ["tous", "Tous"],
              ["mes-sources", "Mes sources"],
              ["enregistres", "Enregistrés"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-11 shrink-0 cursor-pointer rounded-md px-4 text-sm font-semibold transition-colors ${
                tab === value ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {sources.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par source">
            <button
              type="button"
              aria-pressed={sourceFilter === null}
              onClick={() => setSourceFilter(null)}
              className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm font-semibold ${
                sourceFilter === null ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft hover:border-lime"
              }`}
            >
              Toutes les sources
            </button>
            {sources.map((source) => (
              <button
                key={source.slug}
                type="button"
                aria-pressed={sourceFilter === source.slug}
                onClick={() => setSourceFilter(sourceFilter === source.slug ? null : source.slug)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border py-1 pl-1.5 pr-4 text-sm font-semibold ${
                  sourceFilter === source.slug ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-soft hover:border-lime"
                }`}
              >
                <SourceAvatar source={source} size={26} />
                {source.name}
              </button>
            ))}
          </div>
        )}

        <p className="mt-5 text-sm font-semibold text-ink-soft" aria-live="polite">
          {loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres" : "appel d'offres"}`}
        </p>

        <div className="mt-4 space-y-4">
          {tenders.map((tender) => (
            <TenderItem key={tender.id} tender={tender} source={sources.find((s) => s.id === tender.source)} />
          ))}
        </div>

        {!loading && !error && tenders.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
            <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
              {tab === "mes-sources" && "Tu ne suis aucune source pour le moment, ou elles n'ont pas d'appel d'offres actif."}
              {tab === "enregistres" && "Tu n'as encore rien enregistré. Utilise « Enregistrer » sur un appel d'offres pour le retrouver ici."}
              {(tab === "pour-toi" || tab === "tous") && "Aucun appel d'offres actif ne correspond encore à ton profil. Nous en collectons chaque jour."}
            </p>
            {tab === "mes-sources" && (
              <a href="/sources" className="mt-4 inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime">
                Choisir des sources à suivre
              </a>
            )}
            {tab === "pour-toi" && (
              <button
                type="button"
                onClick={() => setTab("tous")}
                className="mt-4 min-h-11 cursor-pointer rounded px-4 text-sm font-semibold text-ink underline underline-offset-4 hover:text-lime"
              >
                Voir tous les appels d'offres
              </button>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {hasMore && (
          <div className="mt-6 text-center">
            <button
              type="button"
              disabled={loading}
              onClick={() => void load(page + 1, false)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-6 text-[15px] font-semibold text-ink hover:border-lime disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Voir plus
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
