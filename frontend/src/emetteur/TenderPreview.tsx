import { useState, type ReactNode } from "react";
import { Building2, Calendar, ChevronDown, Eye, FileText, MapPin, Scale, Sparkles, Tag, Timer } from "lucide-react";
import { Tag2 } from "../components/TenderItem";
import { DownloadsIcon, SavesIcon, SharesIcon, ViewsIcon } from "../components/icons/InteractionIcons";
import VerifiedBadge from "../components/icons/VerifiedBadge";
import { formatRemaining, useNow } from "../lib/countdown";
import { shortDate } from "../lib/dates";
import { Picture } from "./ui";

// Aperçu de la carte d'un AO publié sur AOMakity, calqué sur la carte du fil (components/TenderItem.tsx) : mêmes blocs, même
// ordre. En plus : l'image, les pièces et critères, et « Postuler ». En moins : « Lancé par » (l'émetteur est déjà en tête)
// et « Clics » (pas d'annonce externe à ouvrir). Seul « Voir plus » fonctionne : il montre l'ordre décidé par Kevin le
// 28/12/2026, d'abord ce que l'émetteur a écrit (description, pièces, critères), puis le résumé de l'IA, à part.
const ACTIONS = [
  { Icon: ViewsIcon, label: "Vues" },
  { Icon: SavesIcon, label: "Favoris" },
  { Icon: DownloadsIcon, label: "PDF" },
  { Icon: SharesIcon, label: "Partages" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="font-sans! text-sm font-bold text-ink">{title}</h3>
      <div className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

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
  hasDocument,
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
  docs: { label: string; required: boolean }[];
  criteria: { label: string; points: number }[];
  hasDocument: boolean;
}) {
  const [open, setOpen] = useState(false);
  const now = useNow(60_000);
  // Conakry est à l'heure UTC : la date saisie se lit telle quelle.
  const left = date ? Date.parse(`${date}T${time || "17:00"}:00Z`) - now : 0;
  const facts = [
    { icon: FileText, value: docs.length > 0 ? `${docs.length} pièce${docs.length > 1 ? "s" : ""} à fournir` : "" },
    { icon: Scale, value: criteria.length > 0 ? `${criteria.length} critère${criteria.length > 1 ? "s" : ""} de notation` : "" },
  ].filter((fact) => fact.value);

  const intro = description || (hasDocument ? "Le résumé de ton document s'affichera ici après la publication." : "");
  const more = description.length > 110 || docs.length > 0 || criteria.length > 0 || hasDocument;

  return (
    <aside aria-label="Aperçu pour les soumissionnaires">
      <h2 className="font-sans! mb-2.5 flex items-center gap-2 text-sm font-bold text-ink-soft">
        <Eye className="h-4 w-4" aria-hidden="true" /> Vu par les soumissionnaires
      </h2>
      <article className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(22,33,26,0.04)]">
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
          {intro && (
            <div className="relative mt-3">
              <p className={`whitespace-pre-line break-words text-[15px] leading-relaxed text-ink-soft ${open ? "" : "line-clamp-3"}`}>{intro}</p>
              {more && !open && intro.length > 110 && (
                <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="absolute bottom-0 right-0 cursor-pointer bg-gradient-to-l from-white from-75% to-transparent pl-10 text-[15px] font-bold leading-relaxed text-ink">
                  … Voir plus
                </button>
              )}
            </div>
          )}
          {more && !open && intro.length <= 110 && (
            <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="mt-1 cursor-pointer text-[15px] font-bold leading-relaxed text-ink">
              Voir plus
            </button>
          )}
          {image && (
            <div className="mt-3 overflow-hidden rounded-lg">
              <Picture src={image} />
            </div>
          )}

          {open && (
            <div className="mt-4 space-y-4">
              {docs.length > 0 && (
                <Section title="Pièces à fournir">
                  <ul className="space-y-1">
                    {docs.map((doc, i) => (
                      <li key={i} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words">{doc.label}</span>
                        {!doc.required && <span className="shrink-0 text-[13px]">Facultative</span>}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {criteria.length > 0 && (
                <Section title="Critères de notation">
                  <ul className="space-y-1">
                    {criteria.map((item, i) => (
                      <li key={i} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words">{item.label}</span>
                        <span className="shrink-0 font-bold tabular-nums text-ink">{item.points} pts</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {hasDocument && (
                <div className="rounded-lg bg-surface p-3.5">
                  <h3 className="font-sans! flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Sparkles className="h-4 w-4 shrink-0 text-lime" aria-hidden="true" /> Résumé du document par l'IA
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">Écrit à partir de ton PDF après la publication : lots, garantie, durée, visite des lieux.</p>
                </div>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-expanded className="cursor-pointer text-[15px] font-bold text-ink">
                Voir moins
              </button>
            </div>
          )}

          {(region || sector || type) && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {region && <Tag2 icon={MapPin}>{region}</Tag2>}
              {sector && <Tag2 icon={Building2}>{sector}</Tag2>}
              {type && <Tag2 icon={Tag}>{type}</Tag2>}
            </div>
          )}
          {!open && facts.length > 0 && (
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
