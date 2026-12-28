import { useEffect, useState } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import { fetchIssuerTender, tenderDocumentUrl, tenderImageUrl, tenderState, type IssuerTender } from "../lib/issuer";
import { CARD, Empty, Picture, StatePill, formatDeadline } from "./ui";

// Page d'un appel d'offres publié. Les parties « Candidatures » et « Résultat » viendront avec le dépôt en ligne.
export default function PublicationPage() {
  const { id = "" } = useParams();
  const [tender, setTender] = useState<IssuerTender | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchIssuerTender(id)
      .then((value) => !cancelled && setTender(value))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (failed) return <Empty title="Appel d'offres introuvable" />;
  if (!tender) return null;
  if (tender.status === "draft") return <Navigate to={`/app/emetteur/publier/${tender.id}`} replace />;

  const facts = [
    ["Date limite", tender.deadlineAt ? formatDeadline(tender.deadlineAt) : null],
    ["Type", tender.procurementType],
    ["Secteur", tender.sector],
    ["Région", tender.region],
    ["Référence", tender.reference],
  ].filter((fact): fact is [string, string] => !!fact[1]);

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/app/emetteur/publications" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-lime-deep">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Mes publications
      </Link>
      <article className={`${CARD} mt-2 overflow-hidden`}>
        <Picture src={tenderImageUrl(tender)} />
        <div className="p-5 sm:p-7">
          <StatePill state={tenderState(tender)} />
          <h2 className="mt-3 font-head text-[24px] font-bold leading-tight text-ink">{tender.title}</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className="text-[15px] font-bold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {tender.description && <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-ink">{tender.description}</p>}
          {tender.document && (
            <a href={tenderDocumentUrl(tender.id)} target="_blank" rel="noreferrer" className="mt-6 inline-flex min-h-11 items-center gap-2 text-[15px] font-bold text-lime-deep">
              <FileText className="h-5 w-5" aria-hidden="true" /> {tender.document.name}
            </a>
          )}
        </div>
      </article>
    </div>
  );
}
