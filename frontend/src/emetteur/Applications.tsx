import { useEffect, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import CompanyBadge from "../components/CompanyBadge";
import Countdown from "../components/Countdown";
import { NoticeIcon, OrgIcon, OrganisationIcon, PieceIcon } from "../components/icons/MenuImages";
import { natureLine, sizeLabel } from "../components/OrganisationProfileView";
import { mediaUrl } from "../lib/api";
import { applicationPieceUrl, formatSize, formatStamp, type Candidate, type IssuerApplications } from "../lib/candidature";
import { shortDate } from "../lib/dates";
import type { IssuerTender } from "../lib/issuer";
import { CARD, Empty, NumberedCard, formatDeadline } from "./ui";

// Partie « Candidatures » de la page d'un AO (30/12/2026, demande de Kevin) : une carte par entreprise, un clic ouvre
// son écran de détail (openId, tenu par la page : l'onglet « Candidatures » ramène à la liste). Jusqu'à la date limite, le serveur ne donne que le nombre de dossiers.
export default function Applications({
  tender,
  data,
  failed,
  openId,
  onOpen,
}: {
  tender: IssuerTender;
  data: IssuerApplications | null;
  failed: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
}) {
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

  const index = data.applications.findIndex((a) => a.id === openId);
  if (index >= 0) return <Detail candidate={data.applications[index]} tender={tender} position={index} all={data.applications} onOpen={onOpen} />;
  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {data.applications.map((a) => (
        <li key={a.id} className="min-w-0">
          <button type="button" onClick={() => onOpen(a.id)} className={`${CARD} h-full w-full cursor-pointer p-5 text-left transition hover:border-lime`}>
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
      <OrgIcon name="identifiants" className="h-14 w-14" />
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

function Info({ icon, label, wide = false, children }: { icon: ReactNode; label: string; wide?: boolean; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className={`flex min-w-0 items-start gap-3 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center">{icon}</span>
      <div className="min-w-0">
        <dt className="text-sm text-ink-soft">{label}</dt>
        <dd className="mt-0.5 break-words text-[15px] font-bold text-ink">{children}</dd>
      </div>
    </div>
  );
}

// Repère de la carte du haut : ce qui concerne la candidature, jamais ce que « L'entreprise » dit déjà dessous.
function Fact({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center">{icon}</span>
      <div className="min-w-0">
        <dt className="text-sm text-ink-soft">{label}</dt>
        <dd className="break-words text-[15px] font-bold text-ink">{children}</dd>
      </div>
    </div>
  );
}

const PAGER = "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line text-ink transition hover:border-lime disabled:cursor-default disabled:opacity-35 disabled:hover:border-line";

function Detail({ candidate: a, tender, position, all, onOpen }: { candidate: Candidate; tender: IssuerTender; position: number; all: Candidate[]; onOpen: (id: string) => void }) {
  const previous = all[position - 1];
  const next = all[position + 1];
  const given = a.files.length;
  const asked = tender.requiredDocs.length;
  const c = a.company;
  const files = new Map(a.files.map((f) => [f.index, f]));
  const site = c?.website ? (/^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`) : null;
  const link = "text-lime-deep hover:underline";
  return (
    <div className="space-y-5">
      <section className={CARD}>
        <div className="flex flex-wrap items-center gap-4 p-5">
          <Logo candidate={a} className="h-16 w-16 text-2xl" />
          <h3 className="flex min-w-0 flex-1 items-center gap-2 font-head text-[24px] font-bold text-ink">
            <span className="min-w-0 break-words">{a.companyName}</span>
            <CompanyBadge verified />
          </h3>
          {all.length > 1 && (
            <nav aria-label="Autres candidatures" className="flex w-full items-center justify-between gap-3 sm:w-auto">
              <button type="button" disabled={!previous} onClick={() => previous && onOpen(previous.id)} aria-label={previous ? `Candidature précédente : ${previous.companyName}` : "Candidature précédente"} className={PAGER}>
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <span className="text-[15px] font-semibold tabular-nums text-ink-soft">
                {position + 1} sur {all.length}
              </span>
              <button type="button" disabled={!next} onClick={() => next && onOpen(next.id)} aria-label={next ? `Candidature suivante : ${next.companyName}` : "Candidature suivante"} className={PAGER}>
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
        <dl className="grid gap-4 border-t border-line px-5 py-4 sm:grid-cols-3">
          <Fact icon={<NoticeIcon name="evaluer" className="h-9 w-9" />} label="Dossier">
            {given === asked ? `Complet, ${given} pièce${given > 1 ? "s" : ""}` : `${given} pièce${given > 1 ? "s" : ""} sur ${asked}`}
          </Fact>
          {a.submittedAt && (
            <Fact icon={<OrgIcon name="creation" className="h-9 w-9" />} label="Déposé le">
              {formatStamp(a.submittedAt)}
            </Fact>
          )}
          {a.receiptNo && (
            <Fact icon={<PieceIcon label="attestation" className="h-9 w-9" />} label="Accusé de réception">
              {a.receiptNo}
            </Fact>
          )}
        </dl>
      </section>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <NumberedCard n={1} title="L'entreprise">
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Info icon={<OrganisationIcon className="h-7 w-7" />} label="Forme">{form(a)}</Info>
            <Info icon={<OrgIcon name="siege" className="h-8 w-8" />} label="Siège">{seat(a)}</Info>
            <Info icon={<OrgIcon name="creation" className="h-8 w-8" />} label="Création">{c?.foundedYear}</Info>
            <Info icon={<OrgIcon name="effectif" className="h-8 w-8" />} label="Effectif">{sizeLabel(c?.companySize ?? "")}</Info>
            <Info icon={<OrgIcon name="web" className="h-8 w-8" />} label="Site web">
              {site && (
                <a href={site} target="_blank" rel="noopener noreferrer" className={link}>
                  {site.replace(/^https?:\/\/(www\.)?|\/$/gi, "")}
                </a>
              )}
            </Info>
            <Info icon={<OrgIcon name="email" className="h-8 w-8" />} label="Email">
              {c?.email && (
                <a href={`mailto:${c.email}`} className={link}>
                  {c.email}
                </a>
              )}
            </Info>
            <Info icon={<OrgIcon name="type" className="h-8 w-8" />} label="Secteurs" wide>
              {c?.sectors.join(", ")}
            </Info>
          </dl>
        </NumberedCard>
        <NumberedCard n={2} title="Son dossier">
          <ul className="divide-y divide-line">
            {tender.requiredDocs.map((doc, index) => {
              const file = files.get(index);
              return (
                <li key={index} className="flex min-h-11 items-center gap-3 py-2 text-[15px]">
                  <PieceIcon label={doc.label} className={`h-8 w-8 ${file ? "" : "opacity-40 grayscale"}`} />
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
      </div>
    </div>
  );
}
