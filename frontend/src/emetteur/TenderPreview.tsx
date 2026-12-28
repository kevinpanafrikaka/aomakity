import { Bookmark, Calendar, Eye, FileText, MapPin, Scale, Share2, Tag, Timer } from "lucide-react";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { formatRemaining, useNow } from "../lib/countdown";
import { CARD, Picture, formatDeadline } from "./ui";

// Aperçu de la carte d'un AO publié sur AOMakity : même ordre que les cartes du fil (qui publie, titre, résumé, repères,
// échéance, actions), avec l'image et le bouton « Postuler » propres aux AO d'AOMakity. Rien n'y est cliquable.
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
  const tags = [
    { icon: MapPin, value: region === "National" ? "Toute la Guinée" : region },
    { icon: Tag, value: sector },
    { icon: FileText, value: type },
  ].filter((tag) => tag.value);
  const facts = [
    { icon: FileText, value: docs > 0 ? `${docs} pièce${docs > 1 ? "s" : ""} à fournir` : "" },
    { icon: Scale, value: criteria > 0 ? `${criteria} critère${criteria > 1 ? "s" : ""} de notation` : "" },
  ].filter((fact) => fact.value);

  return (
    <aside aria-label="Aperçu pour les soumissionnaires">
      <h2 className="font-sans! mb-2.5 flex items-center gap-2 text-sm font-bold text-ink-soft">
        <Eye className="h-4 w-4" aria-hidden="true" /> Vu par les soumissionnaires
      </h2>
      <div className={`${CARD} overflow-hidden`}>
        <div className="flex items-center gap-3 px-4 pt-4">
          {logo ? (
            <img src={logo} alt="" className="h-11 w-11 shrink-0 rounded-full border border-line bg-[#ffffff] object-cover" />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-[#16211a] font-bold text-[#ffffff]">{org.charAt(0).toUpperCase()}</span>
          )}
          <span className="min-w-0 flex-1 leading-tight">
            <span className="flex items-center gap-1 text-[15px] font-bold text-ink">
              <span className="truncate">{org}</span>
              {verified && <VerifiedBadge tone="green" />}
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-soft">À l'instant</span>
          </span>
          <span className="shrink-0 rounded-full bg-lime/15 px-2 py-0.5 text-xs font-bold text-lime-deep">Nouveau</span>
        </div>

        <div className="px-4 pb-3.5 pt-3">
          <p className={`line-clamp-3 break-words text-[17px] font-bold leading-snug ${title ? "text-ink" : "text-ink-soft"}`}>{title || "Titre de l'appel d'offres"}</p>
          {description && <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-ink-soft">{description}</p>}
        </div>

        {image && (
          <div className="relative">
            <Picture src={image} />
            {left > 0 && (
              <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#16211a]/90 px-2.5 py-1 text-xs font-bold tabular-nums text-[#ffffff]">
                <Timer className="h-3.5 w-3.5 text-[#9ccc65]" aria-hidden="true" /> Reste {formatRemaining(left).text}
              </span>
            )}
          </div>
        )}

        <div className="px-4 py-3.5">
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map(({ icon: Icon, value }) => (
                <span key={value} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink-soft">
                  <Icon className="h-3.5 w-3.5 text-lime" aria-hidden="true" />
                  {value}
                </span>
              ))}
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
          <p className="mt-3 flex items-center gap-2 text-sm font-bold text-ink">
            <Calendar className="h-4 w-4 shrink-0 text-lime-deep" aria-hidden="true" />
            {date ? `Limite : ${formatDeadline(`${date} ${time || "17:00"}`)}, ${(time || "17:00").replace(":", " h ")}` : "Date limite à choisir"}
          </p>
          <div aria-hidden="true" className="mt-3.5 flex items-center gap-2">
            <span className="flex h-11 flex-1 items-center justify-center rounded-lg bg-lime text-[15px] font-bold text-[#16211a]">Postuler</span>
            <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-ink-soft">
              <Bookmark className="h-5 w-5" />
            </span>
            <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-line text-ink-soft">
              <Share2 className="h-5 w-5" />
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
