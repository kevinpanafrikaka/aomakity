import { Building2, Calendar, ChevronDown, Eye, FileText, MapPin, Scale, Sparkles, Tag, Timer } from "lucide-react";
import { Tag2 } from "../components/TenderItem";
import { DownloadsIcon, SavesIcon, SharesIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { formatRemaining, useNow } from "../lib/countdown";
import { shortDate } from "../lib/dates";
import { Picture } from "./ui";

// Aperçu de la carte d'un AO publié sur AOMakity, calqué sur la carte du fil (components/TenderItem.tsx) : mêmes blocs, même
// ordre. En plus : l'image, les pièces et critères, et « Postuler ». En moins : « Lancé par » (l'émetteur est déjà en tête)
// et « Clics » (pas d'annonce externe à ouvrir). Rien n'y est cliquable (inert).
const ACTIONS = [
  { Icon: ViewsIcon, label: "Vues" },
  { Icon: SavesIcon, label: "Favoris" },
  { Icon: DownloadsIcon, label: "PDF" },
  { Icon: SharesIcon, label: "Partages" },
];

export default function TenderPreview({
  org,
  logo,
  verified,
  image,
  title,
  description,
  region,
  sector,
  type,
  date,
  time,
  docs,
  criteria,
}: {
  org: string;
  logo: string | null;
  verified: boolean;
  image: string | null;
  title: string;
  description: string;
  region: string;
  sector: string;
  type: string;
  date: string;
  time: string;
  docs: number;
  criteria: number;
}) {
  const now = useNow(60_000);
  // Conakry est à l'heure UTC : la date saisie se lit telle quelle.
  const left = date ? Date.parse(`${date}T${time || "17:00"}:00Z`) - now : 0;
  const facts = [
    { icon: FileText, value: docs > 0 ? `${docs} pièce${docs > 1 ? "s" : ""} à fournir` : "" },
    { icon: Scale, value: criteria > 0 ? `${criteria} critère${criteria > 1 ? "s" : ""} de notation` : "" },
  ].filter((fact) => fact.value);

  return (
    <aside aria-label="Aperçu pour les soumissionnaires">
      <h2 className="font-sans! mb-2.5 flex items-center gap-2 text-sm font-bold text-ink-soft">
        <Eye className="h-4 w-4" aria-hidden="true" /> Vu par les soumissionnaires
      </h2>
      <article inert className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
        <div className="px-4 pt-3">
          <div className="flex items-center gap-3">
            {logo ? (
              <img src={logo} alt="" className="h-10 w-10 shrink-0 rounded-full border border-line bg-[#ffffff] object-cover" />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-[#16211a] font-bold text-[#ffffff]">{org.charAt(0).toUpperCase()}</span>
            )}
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1.5 text-[15px] font-bold">
                <span className="flex min-w-0 items-center gap-1 text-ink">
                  <span className="truncate">{org}</span>
                  {verified && <VerifiedBadge tone="green" />}
                </span>
                <span aria-hidden="true" className="font-normal text-ink-soft">·</span>
                <span className="shrink-0 text-lime">Suivre</span>
              </div>
              <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">
                aujourd'hui
                <span className="ml-1 rounded-full bg-lime/15 px-2 py-0.5 text-xs font-bold text-lime-deep">Nouveau</span>
              </span>
            </div>
          </div>

          <p className={`mt-3 break-words text-[17px] font-bold leading-snug ${title ? "text-ink" : "text-ink-soft"}`}>{title || "Titre de l'appel d'offres"}</p>
          {description && (
            <div className="relative mt-3">
              <p className="line-clamp-3 break-words text-[15px] leading-relaxed text-ink-soft">{description}</p>
              {description.length > 110 && (
                <span className="absolute bottom-0 right-0 bg-gradient-to-l from-white from-75% to-transparent pl-10 text-[15px] font-bold leading-relaxed text-ink">… Voir plus</span>
              )}
            </div>
          )}
          {image && (
            <div className="mt-3 overflow-hidden rounded-lg">
              <Picture src={image} />
            </div>
          )}

          {(region || sector || type) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {region && <Tag2 icon={MapPin}>{region}</Tag2>}
              {sector && <Tag2 icon={Building2}>{sector}</Tag2>}
              {type && <Tag2 icon={Tag}>{type}</Tag2>}
            </div>
          )}
          {facts.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-soft">
              {facts.map(({ icon: Icon, value }) => (
                <li key={value} className="inline-flex items-center gap-1.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {value}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-1 gap-y-2">
            <p className="flex items-center gap-1.5 text-[13px] text-ink-soft">
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
              {date ? `Limite : ${shortDate(date)}, ${(time || "17:00").replace(":", " h ")}` : "Date limite à choisir"}
            </p>
            {left > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-2 py-1 text-xs font-bold tabular-nums text-ink-soft">
                <Timer className="h-3.5 w-3.5" aria-hidden="true" /> Reste {formatRemaining(left).text}
              </span>
            )}
          </div>
          <span className="mt-3 flex h-11 items-center justify-center rounded-lg bg-lime text-[15px] font-bold text-[#16211a]">Postuler</span>
        </div>

        <div className="mx-4 mt-3 flex border-t border-line py-1">
          {ACTIONS.map(({ Icon, label }) => (
            <span key={label} className="inline-flex min-h-[3.75rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold text-ink-soft">
              <Icon className="h-5 w-5 shrink-0" />
              {label}
            </span>
          ))}
        </div>
        <div className="mx-4 flex items-center gap-2 border-t border-line py-2.5 text-sm font-bold text-ink-soft">
          <Sparkles className="h-4 w-4 text-lime" aria-hidden="true" />
          AO similaires
          <ChevronDown className="ml-auto h-4 w-4" aria-hidden="true" />
        </div>
      </article>
    </aside>
  );
}
