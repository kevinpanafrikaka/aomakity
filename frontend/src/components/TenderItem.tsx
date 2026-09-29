import { useState } from "react";
import { Building2, Calendar, ExternalLink, MapPin, Tag } from "lucide-react";
import type { SourceProfile, TenderCard } from "../lib/api";
import SourceBadge from "./SourceBadge";
import { daysUntil, deadlineLabel, isRecent, timeAgo } from "../lib/dates";
import { SaveButton, ShareButton, StatsRow } from "./TenderActions";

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

export default function TenderItem({ tender, source }: { tender: TenderCard; source?: SourceProfile }) {
  const [saved, setSaved] = useState(tender.saved ?? false);
  const published = formatDate(tender.published_at);
  const deadline = formatDate(tender.deadline_at);
  const left = daysUntil(tender.deadline_at);
  return (
    <article className="rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(22,33,26,0.04)] transition-shadow hover:shadow-[0_6px_24px_rgba(22,33,26,0.08)] sm:p-6">
      <div className="-mt-2 mb-2 flex items-center justify-between gap-2">
        {source ? <SourceBadge source={source} /> : <span />}
        <span className="flex items-center gap-2 text-xs text-ink-soft">
          {isRecent(tender.published_at) && (
            <span className="rounded-full bg-lime/15 px-2 py-0.5 font-bold text-[#4f7a22]">Nouveau</span>
          )}
          {timeAgo(tender.published_at)}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {tender.procurement_type && <Tag2 icon={Tag}>{tender.procurement_type}</Tag2>}
        {tender.region && <Tag2 icon={MapPin}>{tender.region}</Tag2>}
        {tender.sector && <Tag2 icon={Building2}>{tender.sector}</Tag2>}
      </div>
      {left !== null && (
        <p className={`mt-3 inline-flex rounded-md px-2.5 py-1 text-xs font-bold ${left >= 0 && left <= 3 ? "bg-red-50 text-red-700" : "bg-[#f3f6ef] text-ink-soft"}`}>
          {deadlineLabel(left)}
        </p>
      )}
      <h3 className="mt-3 font-head text-lg font-bold leading-snug text-ink">
        <a href={`/ao/${encodeURIComponent(tender.id)}`} className="hover:text-lime">
          {tender.title}
        </a>
      </h3>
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
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <StatsRow stats={tender.stats} />
        <div className="ml-auto flex items-center gap-1">
          <SaveButton tenderId={tender.id} saved={saved} onChange={setSaved} />
          <ShareButton tenderId={tender.id} title={tender.title} />
        </div>
      </div>
    </article>
  );
}
