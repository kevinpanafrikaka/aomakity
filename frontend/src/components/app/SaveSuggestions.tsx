import { useEffect, useState } from "react";
import { SaveButton } from "../TenderActions";
import { CardIcon, typeIcon } from "../icons/CardIcon";
import { fetchTenders, parseIssuerCard, type TenderCard } from "../../lib/api";
import { daysUntil, deadlineLabel } from "../../lib/dates";

const SHOWN = 3;
const MIN_DAYS = 3; // trop tard pour préparer un dossier en dessous

// « AO suivis », partie Enregistrés presque vide (02/01/2027, demande de Kevin) : de vrais appels d'offres à enregistrer d'un clic,
// à la place d'un mode d'emploi. Forfait payant : selon le profil ; gratuit : par échéance (le classement est payant).
export default function SaveSuggestions({
  prefer,
  savedIds,
  onSaved,
  onBrowse,
}: {
  prefer: { sectors: string[]; regions: string[]; marketTypes: string[] } | null; // null : compte gratuit
  savedIds: Set<string>;
  onSaved: (tender: TenderCard) => void;
  onBrowse: () => void;
}) {
  const [tenders, setTenders] = useState<TenderCard[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTenders(1, 50, undefined, undefined, prefer ? { sort: "relevance", prefer } : { sort: "deadline" })
      .then((r) => !cancelled && setTenders(r.tenders))
      .catch(() => !cancelled && setTenders([]));
    return () => {
      cancelled = true;
    };
    // Une seule lecture à l'ouverture : la liste ne doit pas bouger pendant qu'on choisit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!tenders) return null;
  const list = tenders
    .filter((t) => !t.saved && !savedIds.has(t.id) && (daysUntil(t.deadline_at) ?? -1) >= MIN_DAYS && !parseIssuerCard(t.issuer_card)?.demo)
    .slice(0, SHOWN);

  return (
    <section className="mt-4 rounded-xl border border-line bg-white p-4 sm:p-5">
      <h2 className="font-head text-lg font-bold text-ink">{list.length === 0 ? "Garde ici ce qui t'intéresse" : prefer ? (savedIds.size > 0 ? "À enregistrer aussi" : "À enregistrer pour commencer") : "Ils se terminent bientôt"}</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">
        Touche « Enregistrer » : l'appel d'offres reste ici avec son compte à rebours{prefer ? ", et tu reçois un rappel avant la date limite" : ""}.
      </p>
      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {list.map((t) => {
            const left = daysUntil(t.deadline_at) ?? 0;
            return (
              <li key={t.id} className="flex items-center gap-3 py-3">
                <CardIcon name={typeIcon(t.procurement_type ?? "")} className="hidden h-9 w-9 sm:block" />
                <a href={`/app?ao=${encodeURIComponent(t.id)}`} className="group min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-bold leading-snug text-ink group-hover:text-lime-deep">{t.display_title ?? t.title}</span>
                  <span className="mt-0.5 block text-[13px] text-ink-soft">{[t.region, deadlineLabel(left)].filter(Boolean).join(" · ")}</span>
                </a>
                <SaveButton tenderId={t.id} saved={false} onChange={(saved) => saved && onSaved(t)} />
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={onBrowse} className="mx-auto mt-4 flex min-h-11 cursor-pointer items-center rounded-lg bg-lime px-5 text-sm font-bold text-[#16211a] hover:opacity-90">
        Voir tous les appels d'offres
      </button>
    </section>
  );
}
