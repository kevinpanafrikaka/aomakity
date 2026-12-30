import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, FileText, ListChecks, LoaderCircle, Lock } from "lucide-react";
import CompanyBadge from "../components/CompanyBadge";
import Countdown from "../components/Countdown";
import { natureLine, sizeLabel } from "../components/OrganisationProfileView";
import { mediaUrl } from "../lib/api";
import { applicationPieceUrl, formatSize, formatStamp, type Candidate, type IssuerApplications } from "../lib/candidature";
import { shortDate } from "../lib/dates";
import type { IssuerTender } from "../lib/issuer";
import { CARD, Empty, NumberedCard, formatDeadline } from "./ui";

// Partie « Candidatures » de la page d'un AO (30/12/2026, demande de Kevin) : une carte par entreprise, un clic ouvre
// son écran de détail. Jusqu'à la date limite, le serveur ne donne que le nombre de dossiers.
export default function Applications({ tender, data, failed }: { tender: IssuerTender; data: IssuerApplications | null; failed: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [openId]);

  if (tender.status === "cancelled") return <Empty title="Appel d'offres annulé" text="Les dossiers ne s'ouvrent pas." />;
  if (failed) return <Empty title="Candidatures indisponibles" text="Vérifie ta connexion, puis recharge la page." />;
  if (!data) {
    return (
      <div className="flex justify-center py-16">
        <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
      </div>
    );
  }
  if (data.sealed) return <Sealed tender={tender} count={data.count} />;
  if (data.applications.length === 0) return <Empty title="Aucun dossier reçu" />;

  const open = data.applications.find((a) => a.id === openId);
  if (open) return <Detail candidate={open} tender={tender} onBack={() => setOpenId(null)} />;
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {data.applications.map((a) => (
        <li key={a.id} className="min-w-0">
          <button type="button" onClick={() => setOpenId(a.id)} className={`${CARD} h-full w-full cursor-pointer p-5 text-left transition hover:border-lime`}>
            <span className="flex items-center gap-3">
              <Logo candidate={a} className="h-12 w-12 text-lg" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-base font-bold text-ink">
                  <span className="truncate">{a.companyName}</span>
                  <CompanyBadge verified />
                </span>
                <span className="block truncate text-sm text-ink-soft">{subtitle(a)}</span>
              </span>
            </span>
            <span className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-sm text-ink-soft">
              <span>{a.submittedAt && `Déposé le ${shortDate(a.submittedAt.slice(0, 10))}`}</span>
              <span className="font-bold text-lime-deep">
                {a.files.length} pièce{a.files.length > 1 ? "s" : ""} sur {tender.requiredDocs.length}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Sealed({ tender, count }: { tender: IssuerTender; count: number }) {
  return (
    <div className={`${CARD} flex flex-col items-center px-6 py-14 text-center`}>
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-lime/15 text-lime-deep">
        <Lock className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-head text-[22px] font-bold text-ink">{count === 0 ? "Aucun dossier pour le moment" : `${count} dossier${count > 1 ? "s" : ""} déposé${count > 1 ? "s" : ""}`}</h3>
      {tender.deadlineAt && <p className="mb-4 mt-2 max-w-md text-[15px] text-ink-soft">Les dossiers s'ouvriront tous ensemble après le {formatDeadline(tender.deadlineAt)}.</p>}
      <Countdown deadline={tender.deadlineAt} />
    </div>
  );
}

const form = (a: Candidate) => (a.company?.nature ? natureLine({ nature: a.company.nature, orgType: a.company.orgType ?? "" }) : "");
const seat = (a: Candidate) => [a.company?.city, a.company?.cityRegion !== a.company?.city ? a.company?.cityRegion : ""].filter(Boolean).join(", ");
const subtitle = (a: Candidate) => [form(a), seat(a)].filter(Boolean).join(" · ");

function Logo({ candidate, className }: { candidate: Candidate; className: string }) {
  const url = mediaUrl(candidate.company?.logoKey);
  if (url) return <img src={url} alt="" className={`shrink-0 rounded-full border border-line bg-[#ffffff] object-cover ${className}`} />;
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-[#16211a] font-bold text-[#ffffff] dark:bg-[#2f4a35] ${className}`}>
      {candidate.companyName.charAt(0).toUpperCase()}
    </span>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-0.5 break-words text-[15px] font-bold text-ink">{children}</dd>
    </div>
  );
}

function Detail({ candidate: a, tender, onBack }: { candidate: Candidate; tender: IssuerTender; onBack: () => void }) {
  const c = a.company;
  const files = new Map(a.files.map((f) => [f.index, f]));
  const site = c?.website ? (/^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`) : null;
  const link = "text-lime-deep hover:underline";
  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex min-h-11 cursor-pointer items-center gap-1 text-[15px] font-bold text-lime-deep">
        <ChevronLeft className="h-5 w-5" aria-hidden="true" /> Toutes les candidatures
      </button>
      <section className={`${CARD} flex flex-wrap items-center gap-4 p-5`}>
        <Logo candidate={a} className="h-20 w-20 text-3xl" />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-head text-[24px] font-bold text-ink">
            <span className="min-w-0 break-words">{a.companyName}</span>
            <CompanyBadge verified />
          </h3>
          <p className="text-[15px] text-ink-soft">{subtitle(a)}</p>
        </div>
        {a.submittedAt && (
          <p className="text-[15px] text-ink-soft sm:text-right">
            Déposé le <span className="font-bold text-ink">{formatStamp(a.submittedAt)}</span>
            <span className="block text-sm">Reçu {a.receiptNo}</span>
          </p>
        )}
      </section>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <NumberedCard n={1} title="L'entreprise">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Info label="Forme">{form(a)}</Info>
            <Info label="Siège">{seat(a)}</Info>
            <Info label="Création">{c?.foundedYear}</Info>
            <Info label="Effectif">{sizeLabel(c?.companySize ?? "")}</Info>
            <Info label="Site web">
              {site && (
                <a href={site} target="_blank" rel="noopener noreferrer" className={link}>
                  {site.replace(/^https?:\/\/(www\.)?|\/$/gi, "")}
                </a>
              )}
            </Info>
            <Info label="Email">
              {c?.email && (
                <a href={`mailto:${c.email}`} className={link}>
                  {c.email}
                </a>
              )}
            </Info>
          </dl>
          {!!c?.sectors.length && (
            <div className="mt-5">
              <p className="text-sm text-ink-soft">Secteurs</p>
              <p className="mt-0.5 text-[15px] font-bold text-ink">{c.sectors.join(", ")}</p>
            </div>
          )}
        </NumberedCard>
        <div className="min-w-0 space-y-5">
          <NumberedCard n={2} title="Son dossier">
            <ul className="divide-y divide-line">
              {tender.requiredDocs.map((doc, index) => {
                const file = files.get(index);
                return (
                  <li key={index} className="flex min-h-11 items-center gap-2.5 py-2 text-[15px]">
                    <FileText className={`h-5 w-5 shrink-0 ${file ? "text-lime-deep" : "text-ink-soft"}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 break-words font-semibold text-ink">
                      {doc.label}
                      {file && <span className="block text-sm font-normal text-ink-soft">{formatSize(file.size)}</span>}
                    </span>
                    {file ? (
                      <a href={applicationPieceUrl(tender.id, a.id, index)} target="_blank" rel="noreferrer" aria-label={`Ouvrir : ${doc.label}`} className="flex min-h-11 shrink-0 items-center font-bold text-lime-deep hover:underline">
                        Ouvrir
                      </a>
                    ) : (
                      <span className="shrink-0 text-sm text-ink-soft">Non fournie</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </NumberedCard>
          <NumberedCard n={3} title="Tes exigences">
            <ul className="divide-y divide-line">
              {tender.criteria.items.map((item, i) => (
                <li key={i} className="flex min-h-11 items-center gap-2.5 py-2 text-[15px]">
                  <ListChecks className={`h-5 w-5 shrink-0 ${item.required ? "text-lime-deep" : "text-ink-soft"}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-words font-semibold text-ink">{item.label}</span>
                  <span className="shrink-0 text-sm text-ink-soft">{item.required ? "Obligatoire" : "Un plus"}</span>
                </li>
              ))}
            </ul>
          </NumberedCard>
        </div>
      </div>
    </div>
  );
}
