import { useCallback, useEffect, useRef, useState } from "react";
import { useEmbedded } from "../lib/embedded";
import { useParams } from "react-router-dom";
import { Briefcase, ExternalLink, Flag, LoaderCircle, Share2, SlidersHorizontal, Tag } from "lucide-react";
import ShareSheet from "../components/ShareSheet";
import { SourceAvatar } from "../components/SourceBadge";
import FirmBadge from "../components/FirmBadge";
import { ActiveFilters, type FilterChip } from "../components/app/HeroParts";
import { fetchCompanies, fetchFirm, reportCompany, type CompaniesResult, type CompanyRow, type FirmDetail } from "../lib/api";

// Fiches publiques des entreprises (02/10/2026, décision de Kevin) : les attributaires des marchés publics, sur le
// même modèle que les fiches émetteurs — sauf qu'il n'y a ni suivi ni contacts (pas de données pour ça aujourd'hui).
// Seules les fiches `profile_public = 1` sortent de l'API (validées à la main, voir docs/entreprises.md) : les
// entreprises propres (needs_review = 0) d'abord, les cas à trancher (groupements, personnes probables…) restent en
// brouillon.
const KIND_LABEL: Record<string, string> = { entreprise: "Entreprise", association: "ONG ou association", public: "Organisme public", groupement: "Groupement d'entreprises" };
// Quatre catégories dans la liste (03/10/2026, décision de Kevin), sans menu : Privés, Groupements, ONG (ONG et
// associations, comme chez les émetteurs) et Publics. « Privés » (ex-« Entreprises », renommé le 05/10/2026 — ces
// entreprises ne sont pas publiques) est le défaut, quelle que soit l'origine choisie (Nationales ou
// Internationales) : voir l'origin filter dans MondePage.tsx et les boutons Origine ci-dessous, qui le remettent
// à ce défaut à chaque changement.
export type Category = "entreprise" | "groupement" | "association" | "public";
export const CATEGORY_FILTERS: Array<[Category, string]> = [
  ["entreprise", "Privés"],
  ["groupement", "Groupements"],
  ["association", "ONG"],
  ["public", "Publics"],
];
// Nationale/internationale (02/10/2026, demande de Kevin) : un marché remporté en Guinée n'implique pas une
// entreprise guinéenne (financement international = souvent ouvert à l'international) — posé à la main après
// vérification de chaque fiche contre sa source, voir docs/entreprises.md.
const ORIGIN_LABEL: Record<"nationale" | "internationale", string> = { nationale: "Nationale", internationale: "Internationale" };

function Shell({ children }: { children: React.ReactNode }) {
  if (useEmbedded()) return <div className="pb-6">{children}</div>;
  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
            <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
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

const displayName = (n: string) => n.replace(/\*/g, "").replace(/\s*\/\s*/g, " / ");

// Annuaire des entreprises (03/10/2026, décision de Kevin) : toutes les entreprises enregistrées — fiches d'attributaires et entreprises inscrites sur
// Telemo —, Nationales d'abord (par défaut) puis Internationales (attributaires étrangers, jamais mélangés aux nationales). Les marchés gagnés sont détaillés
// dans AOM Awards et sur la fiche. Pagination côté serveur (1 400+ lignes).
export const ORIGIN_PILLS: Array<["nationale" | "internationale", string]> = [
  ["nationale", "Nationales"],
  ["internationale", "Internationales"],
];
const AVATAR_COLORS = ["#5C6BC0", "#26A69A", "#8D6E63", "#7CB342", "#EF6C00", "#AB47BC", "#546E7A"];
function autoAvatar(name: string): { initials: string; color: string } {
  const words = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !/^(ETS|SARL|SARLU|SAS|SA|SOCIETE|SOCIÉTÉ|ENTREPRISE)$/i.test(w));
  const initials = ((words[0]?.[0] ?? name[0] ?? "?") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { initials, color: AVATAR_COLORS[h % AVATAR_COLORS.length] as string };
}

function ReportBox({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function send() {
    setState("sending");
    const result = await reportCompany(id, text).catch(() => ({ ok: false, message: "Impossible d'envoyer le signalement" }));
    setState(result.ok ? "done" : "error");
    setMessage(result.message ?? "");
  }

  if (state === "done") return <p className="mt-2 text-sm font-semibold text-lime-deep">Merci, nous vérifions cette information.</p>;
  return (
    <div className="mt-2">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <Flag className="h-4 w-4" aria-hidden="true" /> Signaler une erreur
        </button>
      ) : (
        <div className="space-y-2">
          <label htmlFor={`report-${id}`} className="text-sm font-semibold text-ink">Qu'est-ce qui est faux ?</label>
          <textarea
            id={`report-${id}`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={300}
            rows={3}
            className="w-full rounded-lg border border-line bg-white p-3 text-[15px] text-ink focus:outline-2 focus:outline-lime"
            placeholder="Par exemple : ce numéro n'est plus celui de cette entreprise"
          />
          {state === "error" && <p role="alert" className="text-sm text-red-700">{message}</p>}
          <button
            type="button"
            onClick={send}
            disabled={text.trim().length < 5 || state === "sending"}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-ink px-5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            Envoyer
          </button>
        </div>
      )}
    </div>
  );
}

function CompanyItem({ c, rank }: { c: CompanyRow; rank: number }) {
  const auto = autoAvatar(c.name);
  const avatar = <SourceAvatar source={{ accent_color: c.accent_color ?? auto.color, initials: c.initials ?? auto.initials, name: c.name, logo_url: c.logo_url }} size={44} />;
  // Plus rien sous le nom (05/10/2026, demande de Kevin, après réflexion) : ni type, ni origine, ni ville, ni
  // année d'inscription, ni nombre de marchés — juste le nom.
  const head = (
    <>
      <span className="w-6 shrink-0 text-center font-head text-sm font-bold text-ink-soft">{rank}</span>
      {avatar}
      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-1 font-bold leading-snug text-ink">
          <span className="line-clamp-2 break-words">{displayName(c.name)}</span>
          <FirmBadge firm={c} interactive={false} />
        </span>
      </span>
    </>
  );
  // Toute entreprise a maintenant une fiche (05/10/2026, décision de Kevin) : les inscrites de l'annuaire Telemo
  // sans marché connu pointent vers la même adresse /entreprises/:slug, résolue côté serveur par reg_key (voir
  // workers/tenders/src/firms.ts, getRegistryOnlyProfile) — plus de dépliage sur place.
  return (
    <li className="rounded-xl border border-line bg-white p-2.5 pr-3 hover:border-lime">
      <a href={`/entreprises/${c.slug}`} className="flex min-w-0 items-center gap-3 rounded-lg p-1">{head}</a>
    </li>
  );
}

// Identifiant de l'entreprise dans l'annuaire Telemo (company_registry.id = « telemo: » + clé du RCCM, voir le collecteur).
export function registryIdOf(regNumber: string): string {
  return `telemo:${regNumber.toUpperCase().replace(/^RCCM[\s/:-]*/, "").replace(/[^A-Z0-9]/g, "")}`;
}

// Adresse de l'écran de vérification : une entreprise de l'annuaire (voie email Telemo) ou une fiche sans fiche
// d'annuaire (voie document). Une fiche d'attributaire liée à Telemo passe par l'annuaire, donc par l'email.
function verifyQuery(firm: { id: string; slug: string }, regNumber: string | null): string {
  if (firm.id.startsWith("telemo:")) return `registry=${encodeURIComponent(firm.id)}`;
  const own = `firm=${encodeURIComponent(firm.id)}&slug=${encodeURIComponent(firm.slug)}`;
  return regNumber ? `registry=${encodeURIComponent(registryIdOf(regNumber))}&${own}` : own;
}

export function FirmsListPage({
  hideTitle = false,
  query = "",
  kind: kindProp,
  onKindChange,
  hideKindButtons = false,
  origin: originProp,
  onOriginChange,
  hideOriginButtons = false,
  onResult,
}: {
  hideTitle?: boolean;
  query?: string;
  // Même principe que BuyersListPage (04/10/2026) : filtres (type et origine) pilotés depuis l'extérieur (carte
  // d'en-tête d'AOM World), avec les comptes remontés via onResult puisque seule cette liste les connaît (ils
  // viennent de la réponse de /tenders/companies, qui dépend elle-même de l'origine choisie).
  kind?: Category | "";
  onKindChange?: (kind: Category | "") => void;
  hideKindButtons?: boolean;
  origin?: "nationale" | "internationale";
  onOriginChange?: (origin: "nationale" | "internationale") => void;
  hideOriginButtons?: boolean;
  onResult?: (result: CompaniesResult) => void;
}) {
  const [originState, setOriginState] = useState<"nationale" | "internationale">("nationale");
  const origin = originProp ?? originState;
  const setOrigin = onOriginChange ?? setOriginState;
  const [kindState, setKindState] = useState<Category | "">("entreprise"); // « Privés » par défaut, quelle que soit l'origine
  const kind = kindProp ?? kindState;
  const setKind = onKindChange ?? setKindState;
  const [city, setCity] = useState("");
  const [withAwards, setWithAwards] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [data, setData] = useState<CompaniesResult | null>(null);
  const [items, setItems] = useState<CompanyRow[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const seq = useRef(0);
  const moreRef = useRef<HTMLDivElement>(null);
  const q = query.trim().length >= 2 ? query.trim() : "";

  const load = useCallback(
    async (nextPage: number) => {
      const mine = ++seq.current;
      setLoading(true);
      setError(false);
      try {
        const result = await fetchCompanies({ origin, kind: kind || undefined, city: city || undefined, q: q || undefined, awards: withAwards, page: nextPage });
        if (mine !== seq.current) return;
        setData(result);
        onResult?.(result);
        setItems((previous) => (nextPage === 1 ? result.companies : [...previous, ...result.companies]));
        setPage(nextPage);
      } catch {
        if (mine === seq.current) setError(true);
      } finally {
        if (mine === seq.current) setLoading(false);
      }
    },
    [origin, kind, city, q, withAwards, onResult]
  );
  useEffect(() => {
    const timer = setTimeout(() => void load(1), q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, q]);

  const total = data?.pagination.total ?? 0;
  const remaining = total - items.length;

  // Fil continu, comme les listes de sources et d'émetteurs : la page suivante se charge en approchant de la fin.
  useEffect(() => {
    const node = moreRef.current;
    if (!node || loading || error || remaining <= 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load(page + 1);
      },
      { rootMargin: "800px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, loading, error, page]);
  const kindCount = (k: string) => data?.kinds.find((x) => x.kind === k)?.n ?? 0;
  // Quand le filtre par type est affiché dans la carte d'en-tête (hideKindButtons), sa puce est déjà la seule
  // information visible (un second tap la retire) : pas besoin de le répéter ici (bouton « Filtres » et puce).
  const activeCount = [hideKindButtons ? "" : kind, city, withAwards ? "1" : ""].filter(Boolean).length;
  const chips: FilterChip[] = [];
  if (kind && !hideKindButtons) chips.push({ key: "kind", label: CATEGORY_FILTERS.find(([v]) => v === kind)?.[1] ?? kind, onRemove: () => setKind("") });
  if (city) chips.push({ key: "city", label: city, onRemove: () => setCity("") });
  if (withAwards) chips.push({ key: "awards", label: "Avec marchés remportés", onRemove: () => setWithAwards(false) });
  const clearAll = () => {
    if (!hideKindButtons) setKind("");
    setCity("");
    setWithAwards(false);
  };

  return (
    <Shell>
      {!hideTitle && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">Les entreprises</h1>
          <p className="mt-1.5 text-ink-soft">Les entreprises enregistrées, d'après les inscriptions de Telemo et les avis d'attribution publiés. Les marchés remportés sont détaillés dans AOM Awards.</p>
        </>
      )}
      {!hideOriginButtons && (
        <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="Origine">
          {ORIGIN_PILLS.map(([value, label]) => {
            const active = origin === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setOrigin(value);
                  setCity("");
                  setKind("entreprise"); // revient à « Privés » par défaut à chaque changement d'origine (05/10/2026, demande de Kevin)
                }}
                aria-pressed={active}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold ${active ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
              >
                {label} <span className="text-ink-soft">{data ? new Intl.NumberFormat("fr-FR").format(data.counts[value]) : ""}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-2">
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:border-lime"
        >
          <SlidersHorizontal className="h-4 w-4 text-lime" aria-hidden="true" />
          Filtres{activeCount > 0 && ` (${activeCount})`}
        </button>
        {filtersOpen && (
          <div className="mt-2 space-y-2 rounded-xl border border-line bg-surface p-3">
            {!hideKindButtons && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Type d'entreprise">
                {CATEGORY_FILTERS.map(([value, label]) => {
                  const active = kind === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setKind(active ? "" : value)}
                      aria-pressed={active}
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm font-semibold ${active ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink hover:border-lime"}`}
                    >
                      {label} <span className="text-ink-soft">{data ? kindCount(value) : ""}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {origin === "nationale" && data && data.cities.length > 0 && (
                <select aria-label="Ville" value={city} onChange={(e) => setCity(e.target.value)} className="min-h-10 rounded-lg border border-line bg-white px-3 text-[15px] text-ink focus:outline-2 focus:outline-lime">
                  <option value="">Toutes les villes</option>
                  {data.cities.map((c) => (
                    <option key={c.name} value={c.name}>{c.name} ({c.n})</option>
                  ))}
                </select>
              )}
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-[15px] text-ink">
                <input type="checkbox" checked={withAwards} onChange={(e) => setWithAwards(e.target.checked)} className="h-4 w-4 accent-[#7CB342]" />
                Avec marchés remportés
              </label>
            </div>
          </div>
        )}
        <ActiveFilters chips={chips} onClear={clearAll} summary={`${activeCount} filtre${activeCount > 1 ? "s" : ""} actif${activeCount > 1 ? "s" : ""}`} />
      </div>
      {data && <p className="mt-3 text-sm font-semibold text-ink-soft">{new Intl.NumberFormat("fr-FR").format(total)} {total > 1 ? "entreprises" : "entreprise"}</p>}
      {error && <p role="alert" className="mt-4 text-ink-soft">Impossible de charger les entreprises. Réessaie dans un instant.</p>}
      {!loading && !error && items.length === 0 && <p className="mt-3 rounded-xl border border-line bg-white p-5 text-ink-soft">Aucune entreprise ne correspond{q ? ` à « ${q} »` : ""}.</p>}
      <ul className="mt-2 space-y-2">
        {items.map((c, i) => (
          <CompanyItem key={c.id} c={c} rank={i + 1} />
        ))}
      </ul>
      {loading && <Loading />}
      {!loading && remaining > 0 && <div ref={moreRef} className="h-px" aria-hidden="true" />}
    </Shell>
  );
}

const dateFmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null);
// Montants lisibles : les très grands nombres (GNF) deviennent « 1 226,6 milliards GNF », le chiffre exact reste à côté.
// Espaces ordinaires (l'espace fine insécable du format français est presque invisible dans notre police).
const spaced = (n: number) => new Intl.NumberFormat("fr-FR").format(n).replace(/[\u202f\u00a0]/g, " ");
function amountFmt(amount: number | null, currency: string | null): { short: string; exact: string } | null {
  if (!amount) return null;
  const cur = currency ?? "GNF";
  const exact = `${spaced(amount)} ${cur}`;
  const scale = (v: number, unit: string) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(v).replace(/[\u202f\u00a0]/g, " ")} ${unit} ${cur}`;
  if (amount >= 1e9) return { short: scale(amount / 1e9, "milliards"), exact };
  if (amount >= 1e6) return { short: scale(amount / 1e6, "millions"), exact };
  return { short: exact, exact: "" };
}

// Les avis arrivent parfois tout en majuscules : on les remet en casse normale à l'affichage (les sigles courts restent).
const SMALL = new Set(["de", "des", "du", "la", "le", "les", "et", "en", "au", "aux", "pour", "sur", "dans", "à", "d", "l"]);
function tidy(text: string | null, mode: "title" | "sentence"): string {
  if (!text) return "";
  const t = text.trim();
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const upper = letters.replace(/[^A-ZÀ-Þ]/g, "").length;
  if (letters.length > 6 && upper / letters.length > 0.8) {
    const out = t.toLowerCase().split(/(\s+|'|’|-|\/)/).map((w, i) => {
      if (!w || /^\s+$|^['’\-\/]$/.test(w)) return w;
      if (!/[aeiouyàâéèêëîïôùûœ]/.test(w) && w.length <= 5) return w.toUpperCase();
      if (mode === "title" && (i === 0 || !SMALL.has(w))) return w.charAt(0).toUpperCase() + w.slice(1);
      if (mode === "sentence" && i === 0) return w.charAt(0).toUpperCase() + w.slice(1);
      return w;
    });
    return out.join("");
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function FirmDetailPage({ slug: slugProp }: { slug?: string } = {}) {
  const { slug: slugParam = "" } = useParams();
  const slug = slugProp ?? slugParam;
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
  const { firm, stats, awards, registry } = detail;
  const latestIso = awards[0] ? awards[0].awarded_at ?? awards[0].published_at ?? null : null;
  const latest = latestIso ? new Date(latestIso).toLocaleDateString("fr-FR", { month: "short", year: "numeric" }) : null;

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
                  <span className="min-w-0 break-words">{displayName(firm.name)}</span>
                  <FirmBadge firm={firm} className="h-6 w-6" />
                </h1>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-soft sm:text-sm">
                  {KIND_LABEL[firm.kind] ?? firm.kind}
                  {firm.origin && ` · ${ORIGIN_LABEL[firm.origin]}`} · {firm.managed_by === "owner" ? "Page gérée par l'entreprise" : "fiche gérée par AOMakity"}
                </p>
              </div>
              <div className="mt-2 flex shrink-0 items-center gap-2 sm:mt-0">
                {firm.website && (
                  <a href={firm.website} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-4 text-[15px] font-semibold text-ink hover:border-lime">
                    Visiter le site <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
                <button type="button" onClick={() => setShareOpen(true)} aria-label={firm.managed_by === "owner" ? "Partager cette Page" : "Partager cette fiche"} className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-line text-ink hover:border-lime">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
        {firm.description && (
          <div className="px-4 pt-3 sm:px-5">
            <p className="text-[15px] leading-relaxed text-ink-soft">{firm.description}</p>
          </div>
        )}
        {registry && (
          <div className="mt-3 border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Immatriculation</h2>
            <dl className="mt-1.5 space-y-1 text-sm">
              <div><dt className="inline text-ink-soft">N° d'immatriculation : </dt><dd className="inline font-semibold text-ink">{registry.reg_number}</dd></div>
              {registry.registered_year && <div><dt className="inline text-ink-soft">Inscrite depuis : </dt><dd className="inline text-ink">{registry.registered_year}</dd></div>}
              {registry.city && <div><dt className="inline text-ink-soft">Ville : </dt><dd className="inline text-ink">{registry.city}</dd></div>}
              {registry.phone && <div><dt className="inline text-ink-soft">Téléphone : </dt><dd className="inline"><a href={`tel:${registry.phone.replace(/\s/g, "")}`} className="font-semibold text-ink underline underline-offset-2">{registry.phone}</a></dd></div>}
              {registry.address && <div><dt className="inline text-ink-soft">Adresse : </dt><dd className="inline text-ink">{registry.address}</dd></div>}
            </dl>
            <p className="mt-1.5 text-xs text-ink-soft">Source : annuaire des fournisseurs de Telemo. Informations déclarées par l'entreprise.</p>
          </div>
        )}
        {firm.managed_by !== "owner" && firm.kind !== "personne" && (
          <div className="mx-4 mt-3 flex flex-col gap-3 rounded-xl border border-lime/40 bg-lime/10 p-3 sm:mx-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 flex-1 text-sm text-ink">
              <strong>C'est ton entreprise ?</strong> Fais vérifier sa Page pour la gérer toi-même et afficher le badge vert.
            </p>
            <a
              href={`/app/organisation/verifier?${verifyQuery(firm, registry?.reg_number ?? null)}`}
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-lime px-4 text-sm font-bold text-darker hover:opacity-90"
            >
              Vérifier cette Page
            </a>
          </div>
        )}
        <div className="px-4 sm:px-5"><ReportBox id={firm.id} /></div>
        {firm.awards_count > 0 ? (
          <div className="mt-2 grid grid-cols-2 divide-x divide-line border-t border-line">
            <div className="px-2 py-3 text-center">
              <p className="font-head text-3xl font-bold leading-none text-lime-deep sm:text-4xl">{firm.awards_count}</p>
              <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">{firm.awards_count === 1 ? "marché remporté" : "marchés remportés"}</p>
            </div>
            <div className="px-2 py-3 text-center">
              <p className="font-head text-2xl font-bold leading-none text-ink sm:text-3xl">{latest ?? "–"}</p>
              <p className="mt-1 text-xs font-semibold text-ink-soft sm:text-sm">dernier marché</p>
            </div>
          </div>
        ) : (
          <div className="mt-2 border-t border-line px-4 py-3 text-sm text-ink-soft sm:px-5">
            Aucun marché remporté connu pour l'instant — inscrite dans l'annuaire des fournisseurs, pas encore vue gagnante d'un avis d'attribution publié.
          </div>
        )}

        {stats.sectors.length > 0 && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Secteurs remportés</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Tag className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
              {stats.sectors.map((x) => (
                <span key={x.label} className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink-soft">
                  {x.label} · {x.n}
                </span>
              ))}
            </div>
          </div>
        )}

        {awards.length > 0 && (
          <div className="border-t border-line px-4 py-3 sm:px-5">
            <h2 className="text-[11px] font-bold uppercase tracking-wide text-ink-soft">Marchés remportés</h2>
            <p className="mt-0.5 text-xs text-ink-soft">D'après les avis d'attribution publiés par les émetteurs — à vérifier avant de t'en servir.</p>
          </div>
        )}
      </section>

      <ul className="mt-4 space-y-3">
        {awards.map((a) => {
          const amount = amountFmt(a.amount, a.currency);
          const awardDate = dateFmt(a.awarded_at);
          const publishedDate = dateFmt(a.published_at);
          const kind = a.provisional ? "Attribution provisoire" : "Attribution";
          const withLot = a.lot_label ? `${a.lot_label} · ${kind}` : kind;
          const label = awardDate ? `${withLot} · ${awardDate}` : publishedDate ? `${withLot} · avis publié le ${publishedDate}` : withLot;
          const isPdf = !!a.source_url && /\.pdf($|\?)/i.test(a.source_url);
          return (
            <li key={a.id} className="rounded-xl border border-line bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <Briefcase className="mr-1 inline h-3 w-3" aria-hidden="true" />
                {label}
              </p>
              <p className="mt-1 text-[15px] leading-snug text-ink">{tidy(a.object, "sentence")}</p>
              <dl className="mt-3 space-y-1 text-sm">
                {a.buyer && <div><dt className="inline text-ink-soft">Émetteur : </dt><dd className="inline font-semibold text-ink">{tidy(a.buyer, "title")}</dd></div>}
                {amount && (
                  <div>
                    <dt className="inline text-ink-soft">Montant : </dt>
                    <dd className="inline font-semibold text-ink">{amount.short}</dd>
                    {amount.exact && <span className="ml-1 text-xs text-ink-soft">({amount.exact})</span>}
                  </div>
                )}
                {a.sector && <div><dt className="inline text-ink-soft">Secteur : </dt><dd className="inline text-ink">{a.sector}</dd></div>}
                {a.reference && !/\.{3,}/.test(a.reference) && <div><dt className="inline text-ink-soft">Référence : </dt><dd className="inline text-ink">{a.reference}</dd></div>}
              </dl>
              {a.source_url && (
                <a
                  href={a.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-ink hover:border-lime"
                >
                  {isPdf ? "Voir l'avis d'origine (PDF)" : "Voir l'avis d'origine"} <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
