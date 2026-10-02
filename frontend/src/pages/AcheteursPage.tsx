import { useEffect, useState } from "react";
import { useEmbedded } from "../lib/embedded";
import { useNavigate, useParams } from "react-router-dom";
import { Building2, Flag, LoaderCircle, Mail, Phone } from "lucide-react";
import TenderItem, { formatDate } from "../components/TenderItem";
import { SourceAvatar } from "../components/SourceBadge";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import {
  MIN_COUNT_DISPLAY,
  fetchBuyer,
  fetchBuyers,
  fetchTenders,
  rememberNext,
  reportBuyer,
  toggleBuyerFollow,
  type BuyerDetail,
  type BuyerProfile,
  type TenderCard,
} from "../lib/api";

// Fiches publiques des émetteurs : chaque émetteur a la sienne, créée et gérée par AOMakity (sans compte). Les chiffres sont
// calculés à partir des avis ; les contacts sont ceux que l'émetteur a lui-même publiés dans ses avis, avec l'avis d'origine.
const PAGE_SIZE = 10;
const KIND_LABEL: Record<BuyerProfile["kind"], string> = {
  public: "Institution publique",
  bailleur: "Bailleur de fonds",
  ong: "ONG ou association",
  prive: "Entreprise privée",
};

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

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function BuyersListPage({ hideTitle = false, query = "", preloaded = null }: { hideTitle?: boolean; query?: string; preloaded?: BuyerProfile[] | null }) {
  const [fetched, setBuyers] = useState<BuyerProfile[] | null>(null);
  const buyers = fetched ?? preloaded;
  const [error, setError] = useState(false);
  useEffect(() => {
    if (preloaded) return;
    fetchBuyers().then(setBuyers).catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Shell>
      {!hideTitle && (
        <>
          <h1 className="font-head text-3xl font-bold text-ink">Les émetteurs</h1>
          <p className="mt-1.5 text-ink-soft">Les organisations qui lancent les appels d'offres. Chacune a sa fiche : ses avis, ce qu'elle achète et ses contacts.</p>
        </>
      )}
      {error && <p role="alert" className="mt-6 text-ink-soft">Impossible de charger les émetteurs. Réessaie dans un instant.</p>}
      {!buyers && !error && <Loading />}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {buyers?.filter((b) => query.trim().length < 2 || norm(b.name).includes(norm(query.trim()))).map((b) => (
          <a key={b.id} href={`/acheteurs/${b.slug}`} className="flex items-center gap-3 rounded-xl border border-line bg-white p-4 hover:border-lime">
            <SourceAvatar source={{ accent_color: b.accent_color, initials: b.initials, name: b.name, logo_url: b.logo_url }} size={44} />
            <span className="min-w-0">
              <span className="flex items-center gap-1 font-bold text-ink">
                <span className="truncate">{b.name}</span>
                {b.verified === 1 && <VerifiedBadge />}
              </span>
              <span className="text-sm text-ink-soft">
                {b.open_count} ouvert{b.open_count > 1 ? "s" : ""} · {b.total_count} au total
              </span>
            </span>
          </a>
        ))}
      </div>
    </Shell>
  );
}

function ReportBox({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function send() {
    setState("sending");
    const result = await reportBuyer(slug, text).catch(() => ({ ok: false, message: "Impossible d'envoyer le signalement" }));
    setState(result.ok ? "done" : "error");
    setMessage(result.message ?? "");
  }

  if (state === "done") return <p className="mt-3 text-sm font-semibold text-[#4f7a22]">Merci, nous vérifions cette information.</p>;
  return (
    <div className="mt-3">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
          <Flag className="h-4 w-4" aria-hidden="true" /> Signaler une erreur
        </button>
      ) : (
        <div className="space-y-2">
          <label htmlFor="report-text" className="text-sm font-semibold text-ink">Qu'est-ce qui est faux ?</label>
          <textarea
            id="report-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={300}
            rows={3}
            className="w-full rounded-lg border border-line bg-white p-3 text-[15px] text-ink focus:outline-2 focus:outline-lime"
            placeholder="Par exemple : ce numéro n'est plus celui de cet émetteur"
          />
          {state === "error" && <p role="alert" className="text-sm text-red-700">{message}</p>}
          <button
            type="button"
            onClick={send}
            disabled={text.trim().length < 5 || state === "sending"}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-ink px-5 text-sm font-bold text-white disabled:opacity-50"
          >
            Envoyer
          </button>
        </div>
      )}
    </div>
  );
}

export function BuyerDetailPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<BuyerDetail | null | undefined>(undefined);
  const [following, setFollowing] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tenders, setTenders] = useState<TenderCard[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDetail(undefined);
    fetchBuyer(slug)
      .then((found) => {
        if (cancelled) return;
        setDetail(found);
        setFollowing(found?.buyer.following ?? false);
        setFollowers(found?.buyer.follower_count ?? 0);
      })
      .catch(() => !cancelled && setDetail(null));
    void load(1);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  async function load(nextPage: number) {
    setLoading(true);
    try {
      const result = await fetchTenders(nextPage, PAGE_SIZE, undefined, undefined, { buyers: [slug] });
      setTenders((current) => (nextPage === 1 ? result.tenders : [...current, ...result.tenders]));
      setTotal(result.total);
      setPage(nextPage);
    } catch {
      // la liste reste vide
    } finally {
      setLoading(false);
    }
  }

  async function follow() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await toggleBuyerFollow(slug);
      if (result === null) {
        rememberNext(`/acheteurs/${slug}`);
        navigate("/inscription");
        return;
      }
      setFollowing(result);
      setFollowers((n) => Math.max(0, n + (result ? 1 : -1)));
    } finally {
      setBusy(false);
    }
  }

  if (detail === undefined) return <Shell><Loading /></Shell>;
  if (detail === null) {
    return (
      <Shell>
        <p className="text-ink-soft">Cette fiche n'existe pas ou n'est pas encore publique.</p>
        <a href="/acheteurs" className="mt-3 inline-block font-semibold text-ink underline">Voir les émetteurs</a>
      </Shell>
    );
  }
  const { buyer, stats, contacts, withheld } = detail;
  const emails = contacts.filter((c) => c.kind === "email");
  const phones = contacts.filter((c) => c.kind === "phone");
  const first = formatDate(buyer.first_at);
  const autoText = `${buyer.name} a ${buyer.total_count} avis publié${buyer.total_count > 1 ? "s" : ""} sur AOMakity${
    stats.sectors[0] ? `, surtout dans le secteur ${stats.sectors[0].label}` : ""
  }${stats.types[0] ? ` (${stats.types[0].label.toLowerCase()})` : ""}.`;

  return (
    <Shell>
      <a href="/acheteurs" className="text-sm font-semibold text-ink-soft hover:text-ink">← Tous les émetteurs</a>
      <section className="mt-4 rounded-xl border border-line bg-white p-5">
        <div className="flex items-start gap-4">
          <SourceAvatar source={{ accent_color: buyer.accent_color, initials: buyer.initials, name: buyer.name, logo_url: buyer.logo_url }} size={64} />
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">
              <span>{buyer.name}</span>
              {buyer.verified === 1 && <VerifiedBadge />}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft">
              <Building2 className="h-4 w-4" aria-hidden="true" /> {KIND_LABEL[buyer.kind]}
            </p>
          </div>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-ink">{buyer.description ?? autoText}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={follow}
            disabled={busy}
            aria-pressed={following}
            className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg px-6 text-sm font-bold ${following ? "border border-line bg-white text-ink" : "bg-lime text-darker hover:opacity-90"}`}
          >
            {following ? "Suivi" : "Suivre"}
          </button>
          {followers >= MIN_COUNT_DISPLAY && <span className="text-sm text-ink-soft">{followers} abonnés</span>}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-ink-soft">Appels d'offres ouverts</dt>
            <dd className="font-head text-2xl font-bold text-ink">{buyer.open_count}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">Avis publiés</dt>
            <dd className="font-head text-2xl font-bold text-ink">{buyer.total_count}</dd>
            {first && <dd className="text-xs text-ink-soft">depuis le {first}</dd>}
          </div>
        </dl>
      </section>

      {(stats.sectors.length > 0 || stats.types.length > 0 || stats.regions.length > 0) && (
        <section className="mt-5 rounded-xl border border-line bg-white p-5">
          <h2 className="font-head text-lg font-bold text-ink">Ce qu'il achète</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {[...stats.sectors, ...stats.types, ...stats.regions].map((x) => (
              <span key={x.label} className="rounded-full bg-[#f3f6ef] px-3 py-1 text-xs font-semibold text-ink-soft">
                {x.label} · {x.n}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="mt-5 rounded-xl border border-line bg-white p-5">
        <h2 className="font-head text-lg font-bold text-ink">Contacts</h2>
        {emails.length === 0 && phones.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Aucun contact publié dans les avis de cet émetteur pour l'instant.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {[...emails, ...phones].map((c) => (
              <li key={`${c.kind}-${c.value}`} className="flex items-start gap-3">
                {c.kind === "email" ? <Mail className="mt-0.5 h-5 w-5 shrink-0 text-lime" aria-hidden="true" /> : <Phone className="mt-0.5 h-5 w-5 shrink-0 text-lime" aria-hidden="true" />}
                <div className="min-w-0">
                  <a href={c.kind === "email" ? `mailto:${c.value}` : `tel:${c.value.replace(/\s/g, "")}`} className="break-all font-semibold text-ink hover:underline">
                    {c.value}
                  </a>
                  {c.tender_id && (
                    <p className="text-xs text-ink-soft">
                      Vu dans <a href={`/ao/${encodeURIComponent(c.tender_id)}`} className="underline">un de ses avis</a>
                      {c.seen_at ? `, publié le ${formatDate(c.seen_at)}` : ""}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs leading-relaxed text-ink-soft">
          {buyer.verified === 1 ? "Coordonnées vérifiées par AOMakity. " : "Coordonnées reprises des avis publiés par l'émetteur, pas encore vérifiées : contrôle-les avant de t'en servir. "}
          {withheld > 0 && `${withheld} adresse${withheld > 1 ? "s" : ""} individuelle${withheld > 1 ? "s" : ""} ne ${withheld > 1 ? "sont" : "est"} pas affichée${withheld > 1 ? "s" : ""} ici ; elles restent dans les avis d'origine.`}
        </p>
        <ReportBox slug={buyer.slug} />
      </section>

      <h2 className="mt-8 font-head text-xl font-bold text-ink">Ses appels d'offres</h2>
      <div className="mt-4 space-y-4">
        {tenders.map((tender) => (
          <TenderItem key={tender.id} tender={tender} />
        ))}
      </div>
      {loading && <Loading />}
      {!loading && tenders.length === 0 && <p className="mt-2 text-ink-soft">Aucun appel d'offres ouvert pour cet émetteur en ce moment.</p>}
      {!loading && tenders.length < total && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => load(page + 1)} className="min-h-11 cursor-pointer rounded-lg border border-line bg-white px-5 text-sm font-semibold text-ink hover:bg-line">
            Voir plus
          </button>
        </div>
      )}
    </Shell>
  );
}
