import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Building2, Landmark, Rss, Search, Store, X } from "lucide-react";
import { SourceAvatar } from "../SourceBadge";
import VerifiedBadge from "../icons/VerifiedBadge";
import { fetchBuyers, fetchProjects, fetchSources, type BuyerProfile, type SourceProfile } from "../../lib/api";

// Accueil d'AOMakity World (02/10/2026) : recherche unique dans l'annuaire, trois grandes portes (Sources, Émetteurs, Entreprises)
// avec leurs chiffres, puis les sources et les émetteurs les plus actifs.
const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

interface Hit {
  key: string;
  href: string;
  name: string;
  line: string;
  verified: boolean;
  avatar: { accent_color: string | null; initials: string | null; name: string; logo_url: string | null };
}

export function WorldSearchBox({ query, onChange }: { query: string; onChange: (q: string) => void }) {
  return (
    <label className="relative mt-4 block">
      <span className="sr-only">Rechercher une source ou un émetteur</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
      <input
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Rechercher une source ou un émetteur"
        className="min-h-12 w-full rounded-full border border-line bg-white pl-12 pr-11 text-[16px] text-ink shadow-sm placeholder:text-ink-soft focus:outline-2 focus:outline-lime"
      />
      {query && (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer la recherche" className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-[#f0f3ee]">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </label>
  );
}

function Stack({ items }: { items: Array<Hit["avatar"]> }) {
  return (
    <div className="flex -space-x-2">
      {items.slice(0, 5).map((a, i) => (
        <span key={i} className="rounded-full ring-2 ring-white">
          <SourceAvatar source={a} size={32} />
        </span>
      ))}
    </div>
  );
}

export default function WorldHome({ query }: { query: string }) {
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  const [buyers, setBuyers] = useState<BuyerProfile[] | null>(null);
  const [error, setError] = useState(false);
  const [projects, setProjects] = useState<{ total: number; publishers: number } | null>(null);

  useEffect(() => {
    fetchProjects({}).then((r) => setProjects({ total: r.pagination.total, publishers: r.publishers.length })).catch(() => undefined);
    fetchSources().then(setSources).catch(() => setError(true));
    fetchBuyers().then(setBuyers).catch(() => setError(true));
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const q = strip(query.trim());
    if (q.length < 2) return [];
    const fromSources: Hit[] = (sources ?? [])
      .filter((s) => strip(`${s.name} ${s.description ?? ""}`).includes(q))
      .map((s) => ({ key: `s-${s.slug}`, href: `/app/sources/${s.slug}`, name: s.name, line: `Source · ${plural(s.tender_count, "appel d'offres", "appels d'offres")}`, verified: s.verified === 1, avatar: s }));
    const fromBuyers: Hit[] = (buyers ?? [])
      .filter((b) => strip(b.name).includes(q))
      .map((b) => ({ key: `b-${b.slug}`, href: `/app/acheteurs/${b.slug}`, name: b.name, line: `Émetteur · ${plural(b.open_count, "ouvert", "ouverts")}`, verified: b.verified === 1, avatar: b }));
    return [...fromSources, ...fromBuyers].slice(0, 12);
  }, [query, sources, buyers]);

  if (query.trim().length >= 2) {
    return (
      <div className="space-y-2">
        {hits.length === 0 && (sources || error) && <p className="rounded-xl border border-line bg-white p-5 text-ink-soft">Aucun résultat pour « {query.trim()} ».</p>}
        {hits.map((hit) => (
          <a key={hit.key} href={hit.href} className="flex items-center gap-3 rounded-xl border border-line bg-white p-3.5 hover:border-lime">
            <SourceAvatar source={hit.avatar} size={44} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 font-bold text-ink">
                <span className="truncate">{hit.name}</span>
                {hit.verified && <VerifiedBadge />}
              </span>
              <span className="text-sm text-ink-soft">{hit.line}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
          </a>
        ))}
      </div>
    );
  }

  const topSources = [...(sources ?? [])].sort((a, b) => b.tender_count - a.tender_count);
  const topBuyers = (buyers ?? []).slice(0, 6);
  const totalOpen = (buyers ?? []).reduce((n, b) => n + b.open_count, 0);

  const doors = [
    {
      href: "/app/monde/sources",
      Icon: Rss,
      title: "Sources",
      count: sources ? plural(sources.length, "source", "sources") : "…",
      text: "Les sites et organismes qui publient les avis que nous collectons.",
      avatars: topSources.map((s) => s as Hit["avatar"]),
    },
    {
      href: "/app/monde/acheteurs",
      Icon: Building2,
      title: "Émetteurs",
      count: buyers ? plural(buyers.length, "acheteur", "acheteurs") : "…",
      text: "Ministères, projets, ONG et entreprises qui lancent les appels d'offres.",
      avatars: topBuyers.map((b) => b as Hit["avatar"]),
    },
    {
      href: "/app/monde/entreprises",
      Icon: Store,
      title: "Entreprises",
      count: "Bientôt",
      text: "Les entreprises qui remportent les marchés, d'après les avis d'attribution.",
      avatars: [],
    },
  ];

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-ink-soft">Une partie des données n'a pas pu être chargée. Réessaie dans un instant.</p>}

      <div className="grid gap-3 md:grid-cols-3">
        {doors.map(({ href, Icon, title, count, text, avatars }) => (
          <a key={title} href={href} className="group flex flex-col rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] transition-shadow hover:border-lime hover:shadow-[0_6px_24px_rgba(22,33,26,0.08)]">
            <div className="flex items-center justify-between">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-lime/15 text-[#4f7a22]">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <ArrowRight className="h-5 w-5 text-ink-soft transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true" />
            </div>
            <p className="mt-4 font-head text-xl font-bold text-ink">{title}</p>
            <p className="text-sm font-bold text-[#4f7a22]">{count}</p>
            <p className="mt-2 flex-1 text-[15px] leading-relaxed text-ink-soft">{text}</p>
            {avatars.length > 0 && <div className="mt-4"><Stack items={avatars} /></div>}
          </a>
        ))}
      </div>

      {projects && projects.total > 0 && (
        <a href="/app/monde/projets" className="group flex items-center gap-4 rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] hover:border-lime">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lime/15 text-[#4f7a22]">
            <Landmark className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-head text-lg font-bold text-ink">Projets de l'ONU et des bailleurs en Guinée</span>
            <span className="block text-[15px] text-ink-soft">
              {projects.total} projets en cours ou à venir, de {projects.publishers} organismes : anticipe les futurs marchés.
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-ink-soft group-hover:text-ink" aria-hidden="true" />
        </a>
      )}

      {totalOpen > 0 && (
        <p className="rounded-xl bg-[#eef6e0] px-4 py-3 text-[15px] text-ink">
          <strong>{plural(totalOpen, "appel d'offres ouvert", "appels d'offres ouverts")}</strong> chez les émetteurs suivis par AOMakity.
        </p>
      )}

      {topSources.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="font-head text-xl font-bold text-ink">Sources les plus actives</h2>
            <a href="/app/monde/sources" className="text-sm font-bold text-[#4f7a22] hover:underline">Tout voir</a>
          </div>
          <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
            {topSources.slice(0, 6).map((s) => (
              <a key={s.slug} href={`/app/sources/${s.slug}`} className="w-44 shrink-0 snap-start rounded-xl border border-line bg-white p-4 text-center hover:border-lime">
                <span className="mx-auto block w-fit"><SourceAvatar source={s} size={52} /></span>
                <p className="mt-3 flex items-center justify-center gap-1 text-[15px] font-bold text-ink">
                  <span className="truncate">{s.name}</span>
                  {s.verified === 1 && <VerifiedBadge />}
                </p>
                <p className="text-xs font-semibold text-ink-soft">{plural(s.tender_count, "appel d'offres", "appels d'offres")}</p>
              </a>
            ))}
          </div>
        </section>
      )}

      {topBuyers.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="font-head text-xl font-bold text-ink">Émetteurs qui recrutent en ce moment</h2>
            <a href="/app/monde/acheteurs" className="text-sm font-bold text-[#4f7a22] hover:underline">Tout voir</a>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {topBuyers.map((b) => (
              <a key={b.id} href={`/app/acheteurs/${b.slug}`} className="flex items-center gap-3 rounded-xl border border-line bg-white p-4 hover:border-lime">
                <SourceAvatar source={b} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 font-bold text-ink">
                    <span className="truncate">{b.name}</span>
                    {b.verified === 1 && <VerifiedBadge />}
                  </span>
                  <span className="text-sm text-ink-soft">{plural(b.open_count, "ouvert", "ouverts")} · {b.total_count} au total</span>
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
