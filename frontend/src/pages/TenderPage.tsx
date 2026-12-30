import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { LoaderCircle, Lock } from "lucide-react";
import { CardIcon, typeIcon, type CardIconName } from "../components/icons/CardIcon";
import { ShareButton, StatsRow } from "../components/TenderActions";
import SourceBadge from "../components/SourceBadge";
import Countdown from "../components/Countdown";
import { detailSections, formatDate } from "../components/TenderItem";
import { fetchSources, fetchTender, parseSummaryDetails, recordEvent, rememberNext, type SourceProfile, type TenderDetail } from "../lib/api";

// Page d'un appel d'offres pour un visiteur NON connecté (une personne connectée est renvoyée vers son espace, voir
// SharedTender dans App.tsx). Décision de Kevin (26/12/2026, option B) : fiche partiellement verrouillée. Restent
// lisibles la source, le titre, l'émetteur, les dates et la courte présentation ; les rubriques détaillées, le document
// et le lien vers l'annonce d'origine demandent un compte. Les rubriques verrouillées ne sont PAS envoyées dans la page :
// seuls leurs intitulés s'affichent, au-dessus de lignes grises floutées. Après inscription ou connexion, la personne
// revient sur cet AO dans son espace. L'ouverture compte comme une vue.


function Chip({ icon, children }: { icon: CardIconName; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#f3f6ef] px-2.5 py-1 text-xs font-semibold text-ink-soft">
      <CardIcon name={icon} />
      {children}
    </span>
  );
}

function shortIntro(summary: string | null): string | null {
  if (!summary) return null;
  const text = summary.replace(/\s+/g, " ").trim();
  if (text.length <= 260) return text;
  const cut = text.slice(0, 260);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(" ; "));
  return end > 120 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

export default function TenderPage() {
  const { id = "" } = useParams();
  const [tender, setTender] = useState<TenderDetail | null | undefined>(undefined);
  const [source, setSource] = useState<SourceProfile | undefined>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTender(undefined);
    fetchTender(id)
      .then((found) => {
        if (cancelled) return;
        setTender(found);
        if (found) recordEvent(found.id, "view");
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // La fiche de la source est retrouvée une fois l'AO chargé.
  useEffect(() => {
    if (!tender) return;
    fetchSources()
      .then((all) => setSource(all.find((s) => s.id === tender.source)))
      .catch(() => undefined);
  }, [tender]);

  // Après inscription ou connexion, retour sur cet AO dans l'espace (sa carte est épinglée en tête du fil).
  const goSignUp = () => rememberNext(`/app?ao=${encodeURIComponent(id)}`);

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-[#f7f9f5]">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="inline-flex min-h-11 shrink-0 items-center">
            <img src="/brand/logo-sombre.png" alt="AOMakity" width={150} height={30} className="h-7 w-auto" />
          </a>
          <a
            href="/inscription"
            onClick={goSignUp}
            className="inline-flex min-h-11 items-center rounded-md bg-lime px-4 text-sm font-bold text-darker hover:opacity-90"
          >
            Créer un compte
          </a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-8">{children}</main>
    </div>
  );

  if (tender === null) {
    return shell(
      <>
        <h1 className="font-head text-2xl font-bold text-ink">Appel d'offres introuvable</h1>
        <p className="mt-2 text-ink-soft">Il a peut-être été retiré, ou le lien est incomplet.</p>
        <a href="/app" className="mt-4 inline-block font-semibold text-ink underline underline-offset-4 hover:text-lime">
          Voir les appels d'offres
        </a>
      </>
    );
  }
  if (tender === undefined) {
    return shell(
      error ? (
        <p role="alert" className="text-ink-soft">Impossible de charger cet appel d'offres. Réessaie dans un instant.</p>
      ) : (
        <div className="flex justify-center py-20">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )
    );
  }

  const published = formatDate(tender.published_at);
  const deadline = formatDate(tender.deadline_at);
  const details = parseSummaryDetails(tender.summary_details);
  // Courte présentation visible : texte accrocheur, sinon accroche, sinon début du résumé coupé à la phrase.
  const intro = details?.contexte ?? details?.accroche ?? shortIntro(tender.summary);
  const sections = details ? detailSections(details).map((x) => x.label) : [];
  const lockedLabels = sections.length > 0 ? sections.slice(0, 5) : ["Résumé complet", "Conditions pour candidater", "Dépôt de l'offre"];
  const unlocks = ["toutes les rubriques du résumé"];
  if (tender.pdf_url) unlocks.push("le document (PDF)");
  if (tender.source_url) unlocks.push("le lien vers l'annonce d'origine");
  const unlockList = unlocks.length > 1 ? `${unlocks.slice(0, -1).join(", ")} et ${unlocks[unlocks.length - 1]}` : unlocks[0];
  const budget =
    tender.budget_amount != null ? `${new Intl.NumberFormat("fr-FR").format(tender.budget_amount)} ${tender.budget_currency}` : null;

  return shell(
    <article className="rounded-xl border border-line bg-white p-5 sm:p-8">
      {source && (
        <div className="-mt-2 mb-2">
          <SourceBadge source={source} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {tender.procurement_type && <Chip icon={typeIcon(tender.procurement_type)}>{tender.procurement_type}</Chip>}
        {tender.region && <Chip icon="region">{tender.region}</Chip>}
        {tender.sector && <Chip icon="secteur">{tender.sector}</Chip>}
      </div>
      <h1 className="mt-3 font-head text-2xl font-bold leading-snug text-ink sm:text-3xl">{tender.display_title || tender.title}</h1>
      {tender.buyer && <p className="mt-1.5 font-semibold text-ink-soft">{tender.buyer}</p>}

      <dl className="mt-5 grid grid-cols-1 gap-3 border-y border-line py-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-ink-soft">Publié le</dt>
          <dd className="font-semibold text-ink">{published ?? "Non précisé"}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-ink-soft">
            <CardIcon name="limite" /> Date limite
          </dt>
          <dd className="font-semibold text-ink">{deadline ?? "Non précisée"}</dd>
          {tender.deadline_at && (
            <dd className="mt-1">
              <Countdown deadline={tender.deadline_at} />
            </dd>
          )}
        </div>
        {budget && (
          <div>
            <dt className="text-ink-soft">Budget</dt>
            <dd className="font-semibold text-ink">{budget}</dd>
          </div>
        )}
      </dl>

      {intro && <p className="mt-5 text-[15.5px] leading-relaxed text-ink">{intro}</p>}

      {/* Partie verrouillée : intitulés visibles, contenu caché. */}
      <section aria-labelledby="locked-title" className="relative mt-6">
        {/* Rubriques fermées : intitulé + « Voir plus » qui mène à l'inscription (aucun contenu dans la page). */}
        <ul className="divide-y divide-line rounded-xl border border-line">
          {lockedLabels.map((label) => (
            <li key={label}>
              <a
                href="/inscription"
                onClick={goSignUp}
                className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 hover:bg-[#f3f6ef]"
              >
                <span className="text-[15px] font-bold text-lime-deep">{label}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink-soft">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Voir plus
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 id="locked-title" className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <Lock className="h-5 w-5 text-lime" aria-hidden="true" />
            Voir tout l'avis
          </h2>
          <p className="mt-1.5 text-[15px] text-ink-soft">
            Crée un compte gratuit pour lire {unlockList}.
          </p>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <a
              href="/inscription"
              onClick={goSignUp}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-lime px-4 text-[15px] font-bold text-darker hover:opacity-90"
            >
              Créer un compte gratuit
            </a>
            <a
              href="/inscription"
              onClick={goSignUp}
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line px-4 text-[15px] font-semibold text-ink hover:bg-[#f3f6ef]"
            >
              J'ai déjà un compte
            </a>
          </div>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <StatsRow stats={tender.stats} />
        <ShareButton tenderId={tender.id} title={tender.display_title || tender.title} />
      </div>
    </article>
  );
}
