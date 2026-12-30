import { useEffect, useState, type ReactNode } from "react";
import { FileText, ListChecks } from "lucide-react";
import { Navigate, useParams } from "react-router-dom";
import Countdown from "../components/Countdown";
import { fetchIssuerApplications, type IssuerApplications } from "../lib/candidature";
import { PRIORITY_LABELS, fetchIssuerTender, tenderDocumentUrl, tenderImageUrl, tenderState, type IssuerTender } from "../lib/issuer";
import Applications from "./Applications";
import TenderPreview from "./TenderPreview";
import { useIssuerSpace } from "./context";
import { CARD, Empty, NumberedCard, TenderHeader, formatDeadline } from "./ui";

// Page d'un appel d'offres publié (30/12/2026, disposition d'après l'app Station IA de Kevin) : même en-tête que
// « Créer un AO », blocs numérotés à gauche, carte vue par les soumissionnaires à droite.
// « Résultat » se remplira avec l'évaluation des dossiers.
type Tab = "avis" | "candidatures" | "resultat";
const TABS: { key: Tab; label: string }[] = [
  { key: "avis", label: "L'avis" },
  { key: "candidatures", label: "Candidatures" },
  { key: "resultat", label: "Résultat" },
];

export default function PublicationPage() {
  const { id = "" } = useParams();
  const [tender, setTender] = useState<IssuerTender | null>(null);
  const [failed, setFailed] = useState(false);
  const [applications, setApplications] = useState<IssuerApplications | null>(null);
  const [applicationsFailed, setApplicationsFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("avis");
  const [openApplication, setOpenApplication] = useState<string | null>(null);
  const showTab = (next: Tab) => {
    setOpenApplication(null);
    setTab(next);
  };

  useEffect(() => {
    let cancelled = false;
    fetchIssuerTender(id)
      .then((value) => !cancelled && setTender(value))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Chargées dès l'ouverture : le nombre de dossiers s'affiche à côté du nom de l'onglet.
  const published = !!tender && tender.status !== "draft";
  useEffect(() => {
    if (!published) return;
    let cancelled = false;
    fetchIssuerApplications(id)
      .then((value) => !cancelled && setApplications(value))
      .catch(() => !cancelled && setApplicationsFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id, published]);

  if (failed) return <Empty title="Appel d'offres introuvable" />;
  if (!tender) return null;
  if (tender.status === "draft") return <Navigate to={`/app/emetteur/publier/${tender.id}`} replace />;

  return (
    <>
      <TenderHeader title={tender.title} state={tenderState(tender)} backTo="/app/emetteur/publications" sections={TABS.map((t) => (t.key === "candidatures" ? { ...t, count: applications?.count } : t))} current={tab} onSelect={showTab} onBack={openApplication ? () => setOpenApplication(null) : undefined} />
      <div className="mt-6">
        {tab === "avis" && <Notice tender={tender} />}
        {tab === "candidatures" && <Applications tender={tender} data={applications} failed={applicationsFailed} openId={openApplication} onOpen={setOpenApplication} />}
        {tab === "resultat" && <Empty title="Pas encore de résultat" text="Il se publie ici une fois les dossiers évalués." />}
      </div>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-0.5 break-words text-[15px] font-bold text-ink">{children}</dd>
    </div>
  );
}

function Notice({ tender }: { tender: IssuerTender }) {
  const { me, org, verified } = useIssuerSpace();
  const running = tenderState(tender) === "En cours";
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
      <div className="min-w-0 space-y-5">
        <NumberedCard n={1} title="Présentation">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {tender.procurementType && <Fact label="Type de marché">{tender.procurementType}</Fact>}
            {tender.sector && <Fact label="Secteur">{tender.sector}</Fact>}
            {tender.region && <Fact label="Région">{tender.region}</Fact>}
            {tender.reference && <Fact label="Référence">{tender.reference}</Fact>}
          </dl>
          {tender.description && (
            <div className="mt-5">
              <h4 className="font-sans! text-sm text-ink-soft">Description</h4>
              <p className="mt-1 whitespace-pre-line break-words text-[15px] leading-relaxed text-ink">{tender.description}</p>
            </div>
          )}
          {tender.document && (
            <a
              href={tenderDocumentUrl(tender.id)}
              target="_blank"
              rel="noreferrer"
              className="mt-5 flex min-h-12 items-center gap-2.5 rounded-lg border border-line px-3.5 text-[15px] font-bold text-lime-deep transition hover:bg-surface"
            >
              <FileText className="h-5 w-5 shrink-0" aria-hidden="true" /> <span className="truncate">{tender.document.name}</span>
            </a>
          )}
        </NumberedCard>

        <NumberedCard n={2} title="Pièces à fournir">
          <ul className="divide-y divide-line">
            {tender.requiredDocs.map((doc, index) => (
              <li key={index} className="flex min-h-11 items-center gap-2.5 py-2 text-[15px]">
                <FileText className={`h-5 w-5 shrink-0 ${doc.required ? "text-lime-deep" : "text-ink-soft"}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words font-semibold text-ink">{doc.label}</span>
                <span className="shrink-0 text-sm text-ink-soft">{doc.required ? "Obligatoire" : "Facultative"}</span>
              </li>
            ))}
          </ul>
        </NumberedCard>

        <NumberedCard n={3} title="Exigences">
          <ul className="divide-y divide-line">
            {tender.criteria.items.map((item, i) => (
              <li key={i} className="flex min-h-11 items-center gap-2.5 py-2 text-[15px]">
                <ListChecks className={`h-5 w-5 shrink-0 ${item.required ? "text-lime-deep" : "text-ink-soft"}`} aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words font-semibold text-ink">{item.label}</span>
                <span className="shrink-0 text-sm text-ink-soft">{item.required ? "Obligatoire" : "Un plus"}</span>
              </li>
            ))}
          </ul>
          {tender.criteria.priority && (
            <p className="mt-3 border-t border-line pt-4 text-[15px] text-ink-soft">
              Ce qui compte le plus : <b className="text-ink">{tender.criteria.priority === "equilibre" ? "le prix et la qualité" : PRIORITY_LABELS[tender.criteria.priority].toLowerCase()}</b>
            </p>
          )}
        </NumberedCard>

        <NumberedCard n={4} title="Calendrier" aside={running && <Countdown deadline={tender.deadlineAt} />}>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {tender.publishedAt && <Fact label="Publié le">{formatDeadline(tender.publishedAt.slice(0, 16))}</Fact>}
            {tender.deadlineAt && <Fact label="Date limite de dépôt">{formatDeadline(tender.deadlineAt)}</Fact>}
          </dl>
        </NumberedCard>
      </div>

      <section className={`${CARD} p-5 lg:sticky lg:top-8`}>
        <h3 className="font-sans! text-[17px] font-bold text-ink">Aperçu de la carte</h3>
        <div className="mt-4 rounded-xl bg-surface bg-[radial-gradient(var(--color-line)_1.5px,transparent_1.5px)] bg-size-[16px_16px] p-3 sm:p-5">
          <TenderPreview
            org={org?.name ?? me.companyName ?? ""}
            logo={me.companyLogoUrl}
            verified={verified}
            image={tenderImageUrl(tender)}
            title={tender.title}
            description={tender.description}
            region={tender.region ?? ""}
            sector={tender.sector ?? ""}
            type={tender.procurementType ?? ""}
            date={tender.deadlineAt?.slice(0, 10) ?? ""}
            docs={tender.requiredDocs}
            criteria={tender.criteria}
            hasDocument={!!tender.document}
          />
        </div>
      </section>
    </div>
  );
}
