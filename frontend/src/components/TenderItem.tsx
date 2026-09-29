import { useState } from "react";
import { Building2, Calendar, ExternalLink, MapPin, Tag } from "lucide-react";
import type { SourceProfile, TenderCard } from "../lib/api";
import { SourceAvatar } from "./SourceBadge";
import VerifiedBadge from "./icons/VerifiedBadge";
import { SaveButton, ShareButton, StatsRow } from "./TenderActions";
import { daysUntil, deadlineLabel, isRecent, timeAgo } from "../lib/dates";

const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function formatDate(value: string | null): string | null {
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

// Carte du fil, façon publication : en-tête (source, ancienneté), contenu, compteurs, puis barre d'actions pleine largeur.
export default function TenderItem({ tender, source }: { tender: TenderCard; source?: SourceProfile }) {
  const [saved, setSaved] = useState(tender.saved ?? false);
  const published = formatDate(tender.published_at);
  const deadline = formatDate(tender.deadline_at);
  const left = daysUntil(tender.deadline_at);
  const hasStats = Object.values(tender.stats).some((count) => count >= 2);

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
      <div className="px-4 pt-3 sm:px-5">
        <div className="flex items-center gap-3">
          {source && (
            <a href={`/sources/${source.slug}`} aria-label={`Fiche de ${source.name}`} className="shrink-0">
              <SourceAvatar source={source} size={40} />
            </a>
          )}
          <div className="min-w-0 leading-tight">
            {source && (
              <a href={`/sources/${source.slug}`} className="flex items-center gap-1 text-[15px] font-bold text-ink hover:underline">
                <span className="truncate">{source.name}</span>
                {source.verified === 1 && <VerifiedBadge />}
              </a>
            )}
            <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">
              {timeAgo(tender.published_at)}
              {isRecent(tender.published_at) && (
                <span className="ml-1 rounded-full bg-lime/15 px-2 py-0.5 text-xs font-bold text-[#4f7a22]">Nouveau</span>
              )}
            </span>
          </div>
        </div>

        <h3 className="mt-3 !font-sans text-[19px] font-bold leading-snug text-ink">
          <a href={`/ao/${encodeURIComponent(tender.id)}`} className="hover:text-lime">
            {tender.title}
          </a>
        </h3>
        {tender.buyer && <p className="mt-0.5 text-sm font-semibold text-ink-soft">{tender.buyer}</p>}

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {left !== null && (
            <span className={`inline-flex rounded-md px-2.5 py-1 text-xs font-bold ${left >= 0 && left <= 3 ? "bg-red-50 text-red-700" : "bg-[#f3f6ef] text-ink-soft"}`}>
              {deadlineLabel(left)}
            </span>
          )}
          {tender.procurement_type && <Tag2 icon={Tag}>{tender.procurement_type}</Tag2>}
          {tender.region && <Tag2 icon={MapPin}>{tender.region}</Tag2>}
          {tender.sector && <Tag2 icon={Building2}>{tender.sector}</Tag2>}
        </div>

        {tender.summary && <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-ink-soft">{tender.summary}</p>}

        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-soft">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          {deadline ? `Date limite : ${deadline}` : published ? `Publié le ${published}` : "Date non précisée"}
        </p>

        {hasStats && (
          <div className="mt-3">
            <StatsRow stats={tender.stats} />
          </div>
        )}
      </div>

      <div className="mx-4 mt-3 flex border-t border-line py-1 sm:mx-5">
        <SaveButton tenderId={tender.id} saved={saved} onChange={setSaved} bar />
        <ShareButton tenderId={tender.id} title={tender.title} bar />
        {tender.source_url && (
          <a
            href={tender.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md text-sm font-semibold text-ink-soft hover:bg-[#f0f3ee]"
          >
            <ExternalLink className="h-5 w-5" aria-hidden="true" />
            <span className="sm:hidden">Annonce</span>
            <span className="hidden sm:inline">Voir l'annonce</span>
          </a>
        )}
      </div>
    </article>
  );
}
