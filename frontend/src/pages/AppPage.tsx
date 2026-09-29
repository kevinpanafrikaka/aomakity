import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Calendar, ExternalLink, LoaderCircle, LogOut, MapPin, Sparkles, Tag, X } from "lucide-react";
import {
  fetchMyProfile,
  fetchTenders,
  logoutUser,
  type MyProfile,
  type TenderCard,
} from "../lib/api";

// Espace connecté minimal (première version) : « Pour toi » (appels d'offres qui correspondent au profil) et
// « Tous les appels d'offres ». Les liens ouvrent l'annonce d'origine.

const PAGE_SIZE = 10;
type Tab = "pour-toi" | "tous";

const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : DATE_FORMAT.format(date);
}

function Tag2({ icon: Icon, children }: { icon: typeof MapPin; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#f3f6ef] px-2.5 py-1 text-xs font-semibold text-ink-soft">
      <Icon className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
      {children}
    </span>
  );
}

function TenderItem({ tender }: { tender: TenderCard }) {
  const published = formatDate(tender.published_at);
  const deadline = formatDate(tender.deadline_at);
  return (
    <article className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] transition-shadow hover:shadow-[0_6px_24px_rgba(22,33,26,0.08)] sm:p-6">
      <div className="flex flex-wrap gap-2">
        {tender.procurement_type && <Tag2 icon={Tag}>{tender.procurement_type}</Tag2>}
        {tender.region && <Tag2 icon={MapPin}>{tender.region}</Tag2>}
        {tender.sector && <Tag2 icon={Building2}>{tender.sector}</Tag2>}
      </div>
      <h3 className="mt-3 font-head text-lg font-bold leading-snug text-ink">{tender.title}</h3>
      {tender.buyer && <p className="mt-1 text-sm font-semibold text-ink-soft">{tender.buyer}</p>}
      {tender.summary && <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-ink-soft">{tender.summary}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-1.5 text-xs text-ink-soft">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          {deadline ? `Date limite : ${deadline}` : published ? `Publié le ${published}` : "Date non précisée"}
        </p>
        {tender.source_url && (
          <a
            href={tender.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink underline-offset-4 hover:text-lime hover:underline"
          >
            Voir l'annonce
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}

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
        const result = await fetchTenders(
          nextPage,
          PAGE_SIZE,
          tab === "pour-toi" ? { sectors: me.sectors, regions: me.regions, marketTypes: me.marketTypes } : undefined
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
    [me, tab]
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
            Makony<span className="text-lime">.</span>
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
          {tab === "pour-toi"
            ? "Les appels d'offres actifs qui correspondent à ton profil."
            : "Tous les appels d'offres actifs collectés par Makony."}
        </p>

        <div role="tablist" aria-label="Affichage" className="mt-6 inline-flex rounded-lg bg-line p-1">
          {(
            [
              ["pour-toi", "Pour toi"],
              ["tous", "Tous les appels d'offres"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-11 cursor-pointer rounded-md px-4 text-sm font-semibold transition-colors ${
                tab === value ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="mt-5 text-sm font-semibold text-ink-soft" aria-live="polite">
          {loading && tenders.length === 0 ? "Chargement…" : `${total} ${total > 1 ? "appels d'offres" : "appel d'offres"}`}
        </p>

        <div className="mt-4 space-y-4">
          {tenders.map((tender) => (
            <TenderItem key={tender.id} tender={tender} />
          ))}
        </div>

        {!loading && !error && tenders.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-8 text-center">
            <p className="font-head text-lg font-bold text-ink">Rien pour le moment</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-soft">
              Aucun appel d'offres actif ne correspond encore à ton profil. Nous en collectons chaque jour.
            </p>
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
