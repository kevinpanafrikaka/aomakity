import { useEffect, useState } from "react";
import { ArrowLeft, FileText, Lock } from "lucide-react";
import { Link, Navigate, useParams } from "react-router-dom";
import { applicationPieceUrl, fetchIssuerApplications, formatSize, formatStamp, type IssuerApplications } from "../lib/candidature";
import { fetchIssuerTender, tenderDocumentUrl, tenderImageUrl, tenderState, type IssuerTender } from "../lib/issuer";
import { CARD, Empty, Picture, StatePill, formatDeadline } from "./ui";

// Page d'un appel d'offres publié : l'avis et les candidatures (28/12/2026). Le résultat viendra avec la notation.
// Les dossiers restent fermés jusqu'à la date limite : avant, le serveur ne renvoie que leur nombre.
export default function PublicationPage() {
  const { id = "" } = useParams();
  const [tender, setTender] = useState<IssuerTender | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"avis" | "candidatures">("avis");
  const [apps, setApps] = useState<IssuerApplications | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchIssuerTender(id)
      .then((value) => !cancelled && setTender(value))
      .catch(() => !cancelled && setFailed(true));
    fetchIssuerApplications(id)
      .then((value) => !cancelled && setApps(value))
      .catch(() => undefined);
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
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Publications
      </Link>
      <div role="tablist" className="mt-2 flex gap-2">
        {(
          [
            ["avis", "L'avis"],
            ["candidatures", apps ? `Candidatures (${apps.count})` : "Candidatures"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`min-h-11 cursor-pointer rounded-full px-4 text-[15px] font-bold ${tab === key ? "bg-ink text-white" : "border border-line bg-white text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "candidatures" ? (
        <Applications tenderId={tender.id} apps={apps} />
      ) : (
      <article className={`${CARD} mt-3 overflow-hidden`}>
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
      )}
    </div>
  );
}

function Applications({ tenderId, apps }: { tenderId: string; apps: IssuerApplications | null }) {
  if (!apps) return <p className={`${CARD} mt-3 p-5 text-ink-soft`}>Chargement des candidatures…</p>;
  const plural = apps.count > 1 ? "s" : "";
  if (apps.sealed) {
    return (
      <section className={`${CARD} mt-3 p-5 sm:p-7`}>
        <p className="flex items-center gap-2 text-[17px] font-bold text-ink">
          <Lock className="h-5 w-5 text-lime-deep" aria-hidden="true" />
          {apps.count} dossier{plural} déposé{plural}
        </p>
        <p className="mt-1 text-[15px] text-ink-soft">
          {apps.opensAt ? `Ils s'ouvrent le ${formatStamp(apps.opensAt)}, tous en même temps.` : "Appel d'offres annulé : les dossiers ne s'ouvrent pas."}
        </p>
      </section>
    );
  }
  if (apps.applications.length === 0) return <p className={`${CARD} mt-3 p-5 text-[15px] text-ink`}>Aucun dossier déposé.</p>;
  return (
    <ul className="mt-3 space-y-3">
      {apps.applications.map((app) => (
        <li key={app.id} className={`${CARD} p-5`}>
          <p className="text-[17px] font-bold text-ink">{app.companyName}</p>
          {app.submittedAt && (
            <p className="text-sm text-ink-soft">
              Déposé le {formatStamp(app.submittedAt)} · {app.receiptNo}
            </p>
          )}
          <ul className="mt-3 space-y-1.5">
            {app.files.map((file) => (
              <li key={file.index}>
                <a href={applicationPieceUrl(tenderId, app.id, file.index)} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 text-[15px] font-bold text-lime-deep">
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{file.label}</span>
                  <span className="shrink-0 font-normal text-ink-soft">· {formatSize(file.size)}</span>
                </a>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
