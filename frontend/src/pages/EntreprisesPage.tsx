import { useEffect, useRef, useState } from "react";
import { useEmbedded } from "../lib/embedded";
import { useParams } from "react-router-dom";
import { Briefcase, ChevronDown, ExternalLink, LoaderCircle, Share2, Tag } from "lucide-react";
import ShareSheet from "../components/ShareSheet";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { ago } from "./SourcesPage";
import { fetchFirm, fetchFirms, type FirmDetail, type FirmProfile } from "../lib/api";

// Fiches publiques des entreprises (02/10/2026, décision de Kevin) : les attributaires des marchés publics, sur le
// même modèle que les fiches émetteurs — sauf qu'il n'y a ni suivi ni contacts (pas de données pour ça aujourd'hui).
// Seules les fiches `profile_public = 1` sortent de l'API (validées à la main, voir docs/entreprises.md) : les
// entreprises propres (needs_review = 0) d'abord, les cas à trancher (groupements, personnes probables…) restent en
// brouillon.
const KIND_LABEL: Record<string, string> = { entreprise: "Entreprise", association: "Association", public: "Organisme public", groupement: "Groupement d'entreprises" };
const KIND_SHORT = KIND_LABEL;
// Trois catégories dans la liste (02/10/2026, décision de Kevin) : Public, Privé (entreprise + groupement — un
// groupement reste économiquement plusieurs entreprises privées associées pour un marché) et Association (ONG,
// à part : pas une activité commerciale). « Privé » ouvre une mini-carte pour affiner Entreprise/Groupement.
type Category = "public" | "prive" | "association";
const CATEGORY_FILTERS: Array<[Category, string]> = [
  ["public", "Public"],
  ["prive", "Privé"],
  ["association", "Association"],
];
const kindsOf = (category: Category, priveSub: "" | "entreprise" | "groupement"): string[] =>
  category === "public" ? ["public"] : category === "association" ? ["association"] : priveSub ? [priveSub] : ["entreprise", "groupement"];
// Nationale/internationale (02/10/2026, demande de Kevin) : un marché remporté en Guinée n'implique pas une
// entreprise guinéenne (financement international = souvent ouvert à l'international) — posé à la main après
// vérification de chaque fiche contre sa source, voir docs/entreprises.md.
const ORIGIN_LABEL: Record<"nationale" | "internationale", string> = { nationale: "Nationale", internationale: "Internationale" };

function Shell({ children }: { children: React.ReactNode }) {
  if (useEmbedded()) return <div className="pb-6">{children}</div>;
  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            Mon espace
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8">{children}</main>
    </div>
  );
}

const Loading = () => (
  <div className="flex justify-center py-20">
    <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
  </div>
);

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Liste des entreprises : une ligne par fiche, classées par nombre de marchés remportés, filtre par type.
export function FirmsListPage({ hideTitle = false, query = "", preloaded = null }: { hideTitle?: boolean; query?: string; preloaded?: FirmProfile[] | null }) {
  const [fetched, setFirms] = useState<FirmProfile[] | null>(null);
  const firms = fetched ?? preloaded;
  const [error, setError] = useState(false);
  const [category, setCategory] = useState<Category>("prive"); // « Privé » est le filtre par défaut (le plus gros groupe)
  const [priveSub, setPriveSub] = useState<"" | "entreprise" | "groupement">(""); // "" = Entreprise + Groupement
  const [priveMenuOpen, setPriveMenuOpen] = useState(false);
  const priveRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (preloaded) return;
    fetchFirms().then(setFirms).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!priveMenuOpen) return;
    const outside = (event: MouseEvent) => {
      if (priveRef.current && !priveRef.current.contains(event.target as Node)) setPriveMenuOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [priveMenuOpen]);

  const needle = query.trim().length >= 2 ? norm(query.trim()) : "";
  const sorted = [...(firms ?? [])].sort((a, b) => b.awards_count - a.awards_count || a.name.localeCompare(b.name, "fr"));
  const countKinds = (kinds: string[]) => sorted.filter((f) => kinds.includes(f.kind)).length;
  const activeKinds = kindsOf(category, priveSub);
  const shown = sorted.filter((f) => (needle ? norm(`${f.name} ${f.description ?? ""}`).includes(needle) : activeKinds.includes(f.kind)));

  function choose(c: Category) {
    setCategory(c);
    setPriveSub("");
    setPriveMenuOpen(false);
  }
  function choosePriveSub(sub: "" | "entreprise" | "groupement") {
    setCategory("prive");
    setPriveSub(sub);
    setPriveMenuOpen(false);
  }

  return (
    <Shell>
      {!hideTitle && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">Les entreprises</h1>
          <p className="mt-1.5 text-ink-soft">Celles qui remportent les marchés publics, d'après les avis d'attribution publiés. Chaque fiche est vérifiée avant d'apparaître ici.</p>
        </>
      )}
      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les entreprises. Réessaie dans un instant.</p>}
      {!firms && !error && <Loading />}
      {firms && (
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Type d'entreprise">
          {CATEGORY_FILTERS.map(([value, label]) => {
            const active = !needle && category === value;
            if (value !== "prive") {
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => choose(value)}
                  aria-pressed={active}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold ${
                    active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"
                  }`}
                >
                  {label} <span className={active ? "text-white/70" : "text-ink-soft"}>{countKinds(kindsOf(value, ""))}</span>
                </button>
              );
            }
            // « Privé » ouvre une mini-carte pour choisir Entreprise ou Groupement (décision de Kevin, 02/10/2026) :
            // un clic filtre déjà sur les deux (45), la carte affine ensuite sans fermer la liste.
            return (
              <div key={value} ref={priveRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={priveMenuOpen}
                  onClick={() => {
                    choose("prive");
                    setPriveMenuOpen((v) => !v);
                  }}
                  aria-pressed={active}
                  className={`flex w-full cursor-pointer items-center justify-center gap-1 rounded-full border px-3 py-2 text-sm font-semibold ${
                    active ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-lime"
                  }`}
                >
                  <span className="truncate">{priveSub ? KIND_LABEL[priveSub] : label}</span>
                  <span className={active ? "text-white/70" : "text-ink-soft"}>{countKinds(kindsOf("prive", priveSub))}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${priveMenuOpen ? "rotate-180" : ""} ${active ? "text-white/80" : "text-ink-soft"}`} aria-hidden="true" />
                </button>
                {priveMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" aria-hidden="true" onClick={() => setPriveMenuOpen(false)} />
                    <div className="fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-2xl bg-white p-1 shadow-2xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-48 sm:rounded-xl sm:border sm:border-line sm:shadow-[0_12px_32px_rgba(22,33,26,0.16)]">
                      {([["", `Privé (${countKinds(["entreprise", "groupement"])})`], ["entreprise", `Entreprise (${countKinds(["entreprise"])})`], ["groupement", `Groupement (${countKinds(["groupement"])})`]] as const).map(
                        ([sub, optLabel]) => (
                          <button
                            key={sub || "__all"}
                            type="button"
                            onClick={() => choosePriveSub(sub)}
                            className={`flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm sm:min-h-9 ${
                              priveSub === sub ? "bg-[#f0f3ee] font-bold text-ink" : "font-medium text-ink hover:bg-[#f0f3ee]"
                            }`}
                          >
                            {optLabel}
                          </button>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {firms && shown.length === 0 && <p className="mt-4 rounded-xl border border-line bg-white p-5 text-ink-soft">Aucune entreprise ne correspond{needle ? ` à « ${query.trim()} »` : ""}.</p>}
      <ul className="mt-3 space-y-2">
        {shown.map((f, i) => {
          const fresh = ago(f.latest_award_at);
          return (
            <li key={f.id} className="rounded-xl border border-line bg-white p-2.5 pr-3 hover:border-lime">
              <a href={`/entreprises/${f.slug}`} className="flex min-w-0 items-center gap-3 rounded-lg p-1">
                <span className="w-5 shrink-0 text-center font-head text-sm font-bold text-ink-soft">{i + 1}</span>
                <SourceAvatar source={{ accent_color: f.accent_color, initials: f.initials, name: f.name, logo_url: f.logo_url }} size={44} />
                <span className="min-w-0">
                  <span className="flex items-center gap-1 font-bold text-ink">
                    <span className="truncate">{f.name}</span>
                    {f.verified === 1 && <VerifiedBadge />}
                  </span>
                  <span className="block truncate text-[13px] text-ink-soft">
                    {KIND_SHORT[f.kind] ?? f.kind}
                    {f.origin && ` · ${ORIGIN_LABEL[f.origin]}`} · <strong className="text-ink">{f.awards_count}</strong> {f.awards_count === 1 ? "marché remporté" : "marchés remportés"}
                    {fresh && <span className="hidden sm:inline"> · dernier {fresh}</span>}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

const dateFmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);
const amountFmt = (amount: number | null, currency: string | null) => (amount ? `${new Intl.NumberFormat("fr-FR").format(amount)} ${currency ?? "GNF"}` : null);

export function FirmDetailPage() {
  const { slug = "" } = useParams();
  const [detail, setDetail] = useState<FirmDetail | null | undefined>(undefined);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDetail(undefined);
    fetchFirm(slug)
      .then((found) => !cancelled && setDetail(found))
      .catch(() => !cancelled && setDetail(null));
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (detail === undefined) return <Shell><Loading /></Shell>;
  if (detail === null) {
    return (
      <Shell>
        <p className="text-ink-soft">Cette fiche n'existe pas ou n'est pas encore publique.</p>
        <a href="/app/monde/entreprises" className="mt-3 inline-block font-semibold text-ink underline">Voir les entreprises</a>
      </Shell>
    );
  }
  const { firm, stats, awards } = detail;
  const latest = awards[0] ? ago(awards[0].awarded_at ?? awards[0].published_at ?? null) : null;

  return (
    <Shell>
      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} url={`${window.location.origin}/entreprises/${firm.slug}`} title={firm.name} text={`${firm.name} sur AOMakity`} />
      <a href="/app/monde/entreprises" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-lime hover:underline">
        ← AOM World
      </a>

      <section className="mt-3 rounded-xl border border-line bg-white">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="shrink-0 rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
              <SourceAvatar source={{ accent_color: firm.accent_color, initials: firm.initials, name: firm.name, logo_url: firm.logo_url }} size={64} />
            </span>
            <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">
                  <span className="min-w-0 break-words">{firm.name}</span>
                  {firm.verified === 1 && <VerifiedBadge className="h-6 w-6 shrink-0" />}
                </h1>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-soft sm:text-sm">
                  {KIND_LABEL[firm.kind] ?? firm.kind}
                  {firm.origin && ` · ${ORIGIN_LABEL[firm.origin]}`} · fiche gérée par AOMakity
                </p>
              </div>
              <div className="hidden shrink-0 items-center gap-2 sm:flex">
                {firm.website && (
                  <a href={firm.website} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[15px] font-semibold text-ink hover:border-lime">
                    Visiter le site <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
                <button type="button" onClick={() => setShareOpen(true)} aria-label="Partager cette fiche" className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 sm:hidden">
            {firm.website && (
              <a href={firm.website} target="_blank" rel="noopener noreferrer" aria-label="Visiter le site" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink hover:border-lime">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
            <button type="button" onClick={() => setShareOpen(true)} aria-label="Partager cette fiche" className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime">
              <Share2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        {firm.description && (
          <div className="px-4 pt-3 sm:px-5">
            <p className="text-[15px] leading-relaxed text-ink-soft">{firm.description}</p>
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 divide-x divide-line border-t border-line">
          <div className="px-2 py-3 text-center">
            <p className="font-head text-3xl font-bold leading-none text-[#4f7a22] sm:text-4xl">{firm.awards_count}</p>
            <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">{firm.awards_count === 1 ? "marché remporté" : "marchés remportés"}</p>
          </div>
          <div className="px-2 py-3 text-center">
            <p className="font-head text-3xl font-bold leading-none text-ink sm:text-4xl">{latest ?? "–"}</p>
            <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">dernier marché</p>
          </div>
        </div>

        {stats.sectors.length > 0 && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Secteurs remportés</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Tag className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
              {stats.sectors.map((x) => (
                <span key={x.label} className="rounded-full bg-[#f3f6ef] px-3 py-1 text-xs font-semibold text-ink-soft">
                  {x.label} · {x.n}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-line px-4 py-3 sm:px-5">
          <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Marchés remportés</h2>
          <p className="mt-0.5 text-xs text-ink-soft">D'après les avis d'attribution publiés par les émetteurs — à vérifier avant de t'en servir.</p>
        </div>
      </section>

      <ul className="mt-4 space-y-3">
        {awards.map((a) => {
          const amount = amountFmt(a.amount, a.currency);
          const date = dateFmt(a.awarded_at ?? a.published_at);
          return (
            <li key={a.id} className="rounded-xl border border-line bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <Briefcase className="mr-1 inline h-3 w-3" aria-hidden="true" />
                {a.provisional ? "Attribution provisoire" : "Attribution"}
                {date ? ` · ${date}` : ""}
              </p>
              <p className="mt-1 text-[15px] leading-snug text-ink">{a.object}</p>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {a.buyer && <div><dt className="inline text-ink-soft">Émetteur : </dt><dd className="inline font-semibold text-ink">{a.buyer}</dd></div>}
                {amount && <div><dt className="inline text-ink-soft">Montant : </dt><dd className="inline font-semibold text-ink">{amount}</dd></div>}
                {a.sector && <div><dt className="inline text-ink-soft">Secteur : </dt><dd className="inline text-ink">{a.sector}</dd></div>}
              </dl>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
