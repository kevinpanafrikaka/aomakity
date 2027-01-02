import { useRef, useState, type ReactNode } from "react";
import { Building2, Camera, Check, ImagePlus, LoaderCircle, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { OrganisationIcon, OrgIcon } from "./icons/MenuImages";
import { CardIcon } from "./icons/CardIcon";
import type { AccountForm } from "./AccountFields";
import CompanyBadge from "./CompanyBadge";
import { IMAGE_ACCEPT, prepareCoverImage, prepareSquareImage } from "../lib/image";
import { deleteProfileImage, uploadProfileImage, type CompanyVerification, type OrganisationForm } from "../lib/api";
import { COMPANY_SIZES, JOB_ROLES, LEGACY_COMPANY_SIZES, NATURES, ORG_TYPES, SOCIAL_NETWORKS } from "../lib/profileOptions";

// « Mon entreprise » en vraie page de profil (26/12/2026, demande de Kevin : « il ressemble plus à un formulaire
// qu'un écran de profil »). Lecture d'abord : en-tête (logo, nom, nature, siège, vérification, progression), puis
// trois cartes. Chaque carte a son bouton « Modifier » ; un champ vide se présente comme « Ajouter … ». Le
// formulaire complet ne s'ouvre qu'à la demande (EntreprisePage, mode édition).

export type ProfileSection = "about" | "ids" | "contact" | "person" | "prefs";

const CARD = "rounded-2xl border border-line bg-white shadow-[0_2px_24px_rgba(22,33,26,0.05)]";

function labelOf(list: { value: string; label: string }[], value: string): string {
  return list.find((o) => o.value === value)?.label ?? "";
}

// Forme juridique courte : le sigle (« SARL ») plutôt que le libellé complet.
function shortForm(value: string): string {
  const label = labelOf(ORG_TYPES, value);
  return label.split(" · ")[0];
}

export function natureLine(org: Pick<OrganisationForm, "nature" | "orgType">): string {
  const nature = labelOf(NATURES, org.nature);
  if (org.nature === "entreprise" && org.orgType) return [nature, shortForm(org.orgType)].filter(Boolean).join(" · ");
  return nature;
}

export function sizeLabel(value: string): string {
  const label = labelOf([...COMPANY_SIZES, ...LEGACY_COMPANY_SIZES], value);
  if (!label) return "";
  return value === "1" ? label : `${label} personnes`;
}

function ageLine(year: string): string {
  const y = Number(year);
  if (!/^\d{4}$/.test(year) || !y) return "";
  const age = new Date().getFullYear() - y;
  if (age <= 0) return `Créée en ${y}`;
  return `Créée en ${y} · ${age} an${age > 1 ? "s" : ""} d'activité`;
}

function hostOf(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function hrefOf(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

// Pictogrammes des réseaux (dessinés ici : la bibliothèque d'icônes n'a pas de logos de marques).
function SocialIcon({ network }: { network: string }) {
  const common = { className: "h-4 w-4", viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true } as const;
  if (network === "facebook")
    return (
      <svg {...common}>
        <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.6 1.6-1.6h1.7V4.3c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.3V14h2.8v8h3.4z" />
      </svg>
    );
  if (network === "linkedin")
    return (
      <svg {...common}>
        <path d="M6.9 8.6H3.6V20h3.3V8.6zM5.2 3.5a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM20.4 13.5c0-3.1-1.7-5.1-4.4-5.1-1.5 0-2.5.8-3 1.6V8.6H9.8V20h3.3v-5.9c0-1.6.6-2.8 2.1-2.8s2 1.2 2 2.9V20h3.3l-.1-6.5z" />
      </svg>
    );
  if (network === "x")
    return (
      <svg {...common}>
        <path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z" />
      </svg>
    );
  return (
    <svg {...common} fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function EditButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3.5 text-sm font-semibold text-ink-soft transition-colors hover:border-ink/30 hover:text-ink"
    >
      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
      Modifier
    </button>
  );
}

function AddLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-lime-deep hover:underline">
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      {children}
    </button>
  );
}

// Une ligne d'information : pictogramme, intitulé discret, valeur (ou lien « Ajouter … »).
function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 gap-3 py-3.5 first:pt-0 last:pb-0 sm:py-0">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-lime-deep">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/80">{label}</p>
        <div className="mt-0.5 break-words text-[15px] text-ink">{children}</div>
      </div>
    </div>
  );
}

// Carte horizontale (30/12/2026, demande de Kevin) : toute la largeur, informations côte à côte ; empilées sur téléphone.
// `form` : la carte est en cours de modification, ses champs remplacent ses lignes. `locked` : une autre carte l'est.
function Card({ id, title, icon, note, onEdit, form, locked, saved, children }: { id: string; title: string; icon: ReactNode; note?: string; onEdit: () => void; form: ReactNode; locked: boolean; saved: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`${CARD} scroll-mt-24 p-5 sm:p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-x-3">
          <h2 className="flex items-center gap-2 font-head text-lg font-bold text-ink">
            {icon}
            {title}
          </h2>
          {note && <p className="text-sm text-ink-soft">{note}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {saved && (
            <span role="status" className="inline-flex items-center gap-1 text-sm font-semibold text-lime-deep">
              <Check className="h-4 w-4" aria-hidden="true" /> Enregistré
            </span>
          )}
          {!form && !locked && <EditButton onClick={onEdit} label={`Modifier : ${title}`} />}
        </div>
      </div>
      {form ? <div className="mt-4">{form}</div> : <div className="mt-4 divide-y divide-line sm:grid sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] sm:gap-x-6 sm:gap-y-5 sm:divide-y-0">{children}</div>}
    </section>
  );
}

// Logo avec un bouton « appareil photo » posé dessus : on le change sans quitter le profil.
function LogoAvatar({ url, name, onChange }: { url: string | null; name: string; onChange: (url: string | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadProfileImage("logo", await prepareSquareImage(file)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer cette image.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="shrink-0">
      <div className="relative h-24 w-24 sm:h-28 sm:w-28">
        <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#16211a] text-3xl dark:bg-[#2f4a35] font-bold text-[#ffffff] shadow-md">
          {url ? <img src={url} alt={`Logo de ${name}`} className="h-full w-full object-cover" /> : initials || <Building2 className="h-10 w-10 text-[#ffffff]/70" aria-hidden="true" />}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70">
              <LoaderCircle className="h-6 w-6 animate-spin text-ink" aria-label="Envoi en cours" />
            </span>
          )}
        </span>
        <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => void handleFile(e.target.files?.[0])} aria-label="Changer le logo" tabIndex={-1} />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          aria-label={url ? "Changer le logo" : "Ajouter un logo"}
          title={url ? "Changer le logo" : "Ajouter un logo"}
          className="absolute bottom-0 right-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-lime text-[#16211a] shadow hover:bg-[#9ccc65] disabled:opacity-60"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 max-w-[10rem] text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

// Image de couverture choisie par l'organisation (26/12/2026, choix de Kevin) ; sans image, un fond sombre et une
// invitation à en ajouter une. Bouton posé en haut à droite : ajouter, changer ou retirer.
function Cover({ url, onChange }: { url: string | null; onChange: (url: string | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadProfileImage("cover", await prepareCoverImage(file)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer cette image.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteProfileImage("cover");
      onChange(null);
    } catch {
      setError("Impossible de retirer l'image.");
    } finally {
      setBusy(false);
    }
  }

  const pill = "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#000000]/55 px-3 text-xs font-semibold text-[#ffffff] backdrop-blur-sm hover:bg-[#000000]/70 disabled:opacity-60";
  return (
    <div className={`relative ${url ? "aspect-[3/1]" : "h-24 sm:h-28"} bg-[linear-gradient(120deg,#16211A_0%,#1F2A22_55%,#2f4a1f_100%)]`}>
      {url && <img src={url} alt="Image de couverture de l'organisation" className="h-full w-full object-cover" />}
      <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => void handleFile(e.target.files?.[0])} aria-label="Choisir une image de couverture" tabIndex={-1} />
      <div className="absolute right-3 top-3 flex gap-2">
        <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className={pill}>
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : url ? <Camera className="h-3.5 w-3.5" aria-hidden="true" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />}
          {url ? "Changer" : "Ajouter une couverture"}
        </button>
        {url && (
          <button type="button" disabled={busy} onClick={() => void remove()} className={pill} aria-label="Retirer l'image de couverture" title="Retirer l'image de couverture">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="absolute bottom-2 left-3 right-3 rounded bg-white/95 px-2 py-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

// Badge à côté du nom : vert si vérifiée ; gris sinon, et il mène alors à la carte « Vérifie ton entreprise ».
function VerificationChip({ verification }: { verification: CompanyVerification | null }) {
  if (!verification) return null;
  if (verification.verified) return <CompanyBadge verified className="h-7 w-7" />;
  return (
    <a href="#verification" aria-label="Entreprise non vérifiée : la faire vérifier" className="inline-flex rounded-full">
      <CompanyBadge verified={false} className="h-7 w-7" />
    </a>
  );
}

export default function OrganisationProfileView({
  org,
  account,
  searching,
  logo,
  onLogoChange,
  cover,
  onCoverChange,
  verification,
  completion,
  onEdit,
  editing,
  form,
  savedSection,
  children,
}: {
  org: OrganisationForm;
  account: AccountForm; // le responsable du compte et ce que l'entreprise cherche
  searching: boolean; // soumissionnaire : montrer « Ce que tu cherches »
  logo: string | null;
  onLogoChange: (url: string | null) => void;
  cover: string | null;
  onCoverChange: (url: string | null) => void;
  verification: CompanyVerification | null;
  completion: { percent: number };
  onEdit: (section: ProfileSection) => void;
  editing: ProfileSection | null; // carte en cours de modification
  form: ReactNode; // ses champs, avec « Annuler » et « Enregistrer »
  savedSection: ProfileSection | null;
  children?: ReactNode; // carte de vérification, juste sous l'en-tête
}) {
  const place = [org.city, org.cityRegion && org.cityRegion !== org.city ? org.cityRegion : ""].filter(Boolean).join(", ");
  const socials = SOCIAL_NETWORKS.filter((n) => org.socialLinks[n.key]);
  const about = () => onEdit("about");
  const ids = () => onEdit("ids");
  const contact = () => onEdit("contact");
  const person = () => onEdit("person");
  const prefs = () => onEdit("prefs");
  const card = (s: ProfileSection) => ({ id: `org-card-${s}`, form: editing === s ? form : null, locked: editing !== null, saved: savedSection === s });
  // « Compléter » ouvre la première carte où il manque quelque chose.
  const aboutDone = natureLine(org) && org.sectors.length > 0 && org.city && org.foundedYear && (org.companySize || org.nature === "independant");
  const idsDone = org.nature !== "entreprise" || (org.registrationNumber && org.nif);
  const complete = !aboutDone ? about : !idsDone ? ids : !org.proEmail || !org.website ? contact : null;

  return (
    <div className="space-y-5">
      {/* En-tête du profil */}
      <section className={`${CARD} overflow-hidden`}>
        <Cover url={cover} onChange={onCoverChange} />
        <div className="px-5 pb-5 sm:px-7 sm:pb-6">
          {/* Sur ordinateur, le nom et le siège sont à côté de la photo, posés sur la même ligne basse. Seule la photo monte
              sur la couverture : un nom long pousse la ligne vers le bas au lieu de passer sur l'image. */}
          <div className="flex flex-wrap items-end justify-between gap-x-5 sm:flex-nowrap">
            <div className="-mt-12 sm:-mt-10">
              <LogoAvatar url={logo} name={org.name} onChange={onLogoChange} />
            </div>
            <div className="order-last mt-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="font-head text-2xl font-bold leading-tight text-ink sm:text-3xl">{org.name || "Mon organisation"}</h1>
                <VerificationChip verification={verification} />
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-5 text-ink-soft">
                {natureLine(org) && <span>{natureLine(org)}</span>}
                {place && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {place}
                  </span>
                )}
              </p>
            </div>
            <div className="shrink-0">
              {!editing && <EditButton onClick={about} label="Modifier le profil de l'organisation" />}
            </div>
          </div>
          {org.sectors.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Secteurs d'activité">
              {org.sectors.map((s, i) => (
                <li key={s} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${i === 0 ? "bg-[#16211a] text-[#ffffff] dark:bg-[#2f4a35]" : "bg-surface text-ink"}`}>
                  {s}
                </li>
              ))}
            </ul>
          )}

          {completion.percent < 100 && (
            <div className="mt-5 rounded-xl bg-surface p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold text-ink">Profil complet à {completion.percent} %</p>
                {complete && !editing && (
                  <button type="button" onClick={complete} className="cursor-pointer text-sm font-semibold text-lime-deep hover:underline">
                    Compléter
                  </button>
                )}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.percent} aria-label="Profil complet">
                <div className="h-full rounded-full bg-lime" style={{ width: `${completion.percent}%` }} />
              </div>
            </div>
          )}
        </div>
      </section>

      {children}

      {/* À propos : type et siège sont déjà sous le nom, ils ne reviennent ici que s'ils manquent. */}
      <Card {...card("about")} title="À propos" icon={<OrganisationIcon className="h-6 w-6" />} onEdit={about}>
        {!natureLine(org) && (
          <Row icon={<OrgIcon name="type" />} label="Type d'organisation">
            <AddLink onClick={about}>Préciser le type</AddLink>
          </Row>
        )}
        <Row icon={<OrgIcon name="effectif" />} label="Effectif">
          {sizeLabel(org.companySize) || <AddLink onClick={about}>Ajouter l'effectif</AddLink>}
        </Row>
        <Row icon={<OrgIcon name="creation" />} label="Création">
          {ageLine(org.foundedYear) || <AddLink onClick={about}>Ajouter l'année de création</AddLink>}
        </Row>
        {!place && (
          <Row icon={<OrgIcon name="siege" />} label="Siège">
            <AddLink onClick={about}>Ajouter le siège</AddLink>
          </Row>
        )}
      </Card>

      {/* Identifiants officiels */}
      <Card
        {...card("ids")}
        title="Identifiants officiels"
        icon={<OrgIcon name="identifiants" />}
        note="Visibles par toi seul."
        onEdit={ids}
      >
        <Row icon={<span className="text-[11px] font-bold">RC</span>} label="Numéro RCCM">
          {org.registrationNumber ? <span className="font-mono text-[14px]">{org.registrationNumber}</span> : <AddLink onClick={ids}>Ajouter le RCCM</AddLink>}
        </Row>
        <Row icon={<span className="text-[11px] font-bold">NIF</span>} label="NIF">
          {org.nif ? <span className="font-mono text-[14px]">{org.nif}</span> : <AddLink onClick={ids}>Ajouter le NIF</AddLink>}
        </Row>
      </Card>

      {/* Coordonnées */}
      <Card {...card("contact")} title="Coordonnées et réseaux" icon={<OrgIcon name="web" />} onEdit={contact}>
        <Row icon={<OrgIcon name="email" />} label="Email professionnel">
          {org.proEmail ? (
            <a href={`mailto:${org.proEmail}`} className="text-ink hover:underline">
              {org.proEmail}
            </a>
          ) : (
            <AddLink onClick={contact}>Ajouter un email professionnel</AddLink>
          )}
        </Row>
        <Row icon={<OrgIcon name="web" />} label="Site web">
          {org.website ? (
            <a href={hrefOf(org.website)} target="_blank" rel="noopener noreferrer" className="font-semibold text-lime-deep hover:underline">
              {hostOf(org.website)}
            </a>
          ) : (
            <AddLink onClick={contact}>Ajouter le site web</AddLink>
          )}
        </Row>
        <Row icon={<OrgIcon name="reseaux" />} label="Réseaux sociaux">
          {socials.length > 0 ? (
            <ul className="mt-1 flex flex-wrap gap-2">
              {socials.map((n) => (
                <li key={n.key}>
                  <a
                    href={hrefOf(org.socialLinks[n.key])}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={n.label}
                    title={n.label}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink hover:border-ink/30 hover:bg-surface"
                  >
                    <SocialIcon network={n.key} />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <AddLink onClick={contact}>Ajouter Facebook, LinkedIn…</AddLink>
          )}
        </Row>
      </Card>

      {/* Le responsable du compte et ce que l'entreprise cherche : ancienne page « Mon profil » (02/01/2027). */}
      <Card {...card("person")} title="Le responsable du compte" icon={<CardIcon name="independant" className="h-6 w-6" />} note="Visible par toi seul." onEdit={person}>
        <Row icon={<CardIcon name="independant" className="h-6 w-6" />} label="Nom">
          {`${account.firstName} ${account.lastName}`.trim() || <AddLink onClick={person}>Ajouter le nom</AddLink>}
        </Row>
        <Row icon={<OrgIcon name="effectif" />} label="Fonction">
          {labelOf(JOB_ROLES, account.jobRole) || <AddLink onClick={person}>Ajouter la fonction</AddLink>}
        </Row>
        <Row icon={<CardIcon name="messages" className="h-6 w-6" />} label="WhatsApp">
          {account.whatsappNumber || <AddLink onClick={person}>Ajouter un numéro</AddLink>}
        </Row>
      </Card>

      {searching && (
        <Card {...card("prefs")} title="Ce que tu cherches" icon={<CardIcon name="cible" className="h-6 w-6" />} note="Sert au classement et aux alertes des forfaits payants." onEdit={prefs}>
          <Row icon={<CardIcon name="secteur" className="h-6 w-6" />} label="Secteurs recherchés">
            {account.sectors.join(", ") || <AddLink onClick={prefs}>Choisir des secteurs</AddLink>}
          </Row>
          <Row icon={<OrgIcon name="siege" />} label="Régions">
            {account.allRegions ? "Toute la Guinée" : account.regions.join(", ") || <AddLink onClick={prefs}>Choisir des régions</AddLink>}
          </Row>
          <Row icon={<CardIcon name="fournitures" className="h-6 w-6" />} label="Types de marché">
            {account.marketTypes.join(", ") || <AddLink onClick={prefs}>Choisir des types</AddLink>}
          </Row>
        </Card>
      )}
    </div>
  );
}
