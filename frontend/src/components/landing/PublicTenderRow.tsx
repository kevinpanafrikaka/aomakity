import { Building2, MapPin, Tag } from "lucide-react";
import Countdown from "../Countdown";
import { SourceAvatar } from "../SourceBadge";
import type { SourceProfile, TenderCard } from "../../lib/api";
import { appHref } from "../../lib/urls";

// Ligne d'AO de l'accueil public : version légère de la carte de l'app (pas de boutons Enregistrer / Partager,
// qui demandent un compte). Toute la ligne mène à la fiche publique /ao/:id.
// « il y a 3 h » : les dates de publication arrivent sous plusieurs formes selon la source
// (« 2026-12-24 », « 2026-12-24T17:12:55+00:00 », « 2026-12-21T18:33:48 » sans fuseau).
function since(value: string | null): string | null {
  if (!value) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(" ", "T")}Z`;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 60) return min < 2 ? "à l'instant" : `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.round(min / 60)} h`;
  const days = Math.round(min / 1440);
  return days === 1 ? "hier" : `il y a ${days} j`;
}

export default function PublicTenderRow({ tender, source }: { tender: TenderCard; source?: SourceProfile }) {
  const title = tender.display_title || tender.title;
  const published = since(tender.published_at);
  const meta: { icon: typeof MapPin; text: string }[] = [];
  if (tender.buyer) meta.push({ icon: Building2, text: tender.buyer });
  if (tender.region) meta.push({ icon: MapPin, text: tender.region });
  if (tender.sector) meta.push({ icon: Tag, text: tender.sector });

  return (
    <li>
      <a
        href={appHref(`/ao/${encodeURIComponent(tender.id)}`)}
        className="group block rounded-xl border border-line bg-white p-4 transition hover:border-lime hover:shadow-[0_6px_24px_-12px_rgba(31,42,34,0.35)] sm:p-5"
      >
        <div className="flex items-center gap-2 text-[13px] text-ink-soft">
          {source && <SourceAvatar source={source} size={22} />}
          <span className="truncate font-semibold text-ink">{source?.name ?? "Source"}</span>
          {published && <span className="shrink-0">· {published}</span>}
          <span className="ml-auto hidden sm:block">
            <Countdown deadline={tender.deadline_at} />
          </span>
        </div>
        <h3 className="mt-2 line-clamp-2 !font-sans text-[16px] font-bold leading-snug text-ink group-hover:text-lime-deep sm:text-[17px]">
          {title}
        </h3>
        {meta.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-soft">
            {meta.map(({ icon: Icon, text }) => (
              <span key={text} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-lime" aria-hidden="true" />
                <span className="truncate">{text}</span>
              </span>
            ))}
          </div>
        )}
        {tender.deadline_at && (
          <div className="mt-3 sm:hidden">
            <Countdown deadline={tender.deadline_at} />
          </div>
        )}
      </a>
    </li>
  );
}
