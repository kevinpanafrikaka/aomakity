import { useEffect, useRef, useState } from "react";
import { Building2, Check, Lock, TriangleAlert, X } from "lucide-react";
import {
  lookupCompanies,
  type CompanyMatch,
  type OrganisationForm,
} from "../lib/api";
import MultiDropdown from "./MultiDropdown";
import {
  CITIES,
  COMPANY_SIZES,
  ENTREPRISE_FORMS,
  LEGACY_COMPANY_SIZES,
  NATURES,
  REGIONS,
  SECTORS,
  SOCIAL_NETWORKS,
} from "../lib/profileOptions";

// Formulaire entreprise commun (13/10/2026) : « Mon entreprise », tunnel d'abonnement et étape d'inscription.
// forEntreprise : forfait Entreprise (actuel ou en cours de paiement) -> RCCM, NIF, email pro, site et personne à
// facturer deviennent obligatoires. Suggestions tirées de l'annuaire Telemo pendant la saisie du nom ou du RCCM.

export const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

// Domaine d'un site, sans www ni page : même règle que le serveur (company-verify.ts).
export function siteDomain(url: string): string {
  const t = url.trim();
  if (!t) return "";
  try {
    return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Même règle que le serveur (company-verify.ts) : une page de réseau social ne prouve pas qu'on possède un site.
const SOCIAL_HOSTS = ["facebook.com", "fb.com", "linkedin.com", "x.com", "twitter.com", "instagram.com", "tiktok.com", "youtube.com", "wa.me", "whatsapp.com"];
function isSocialPage(url: string): boolean {
  const host = siteDomain(url);
  return SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export type OrganisationSection = "about" | "ids" | "contact";

function Field({
  id,
  label,
  optional,
  hint,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
        {optional && (
          <span className="font-normal text-ink-soft"> (facultatif)</span>
        )}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export default function OrganisationFields({
  org,
  onChange,
  forEntreprise,
  extended = false,
  section,
  verifiedDomain = null,
}: {
  org: OrganisationForm;
  onChange: (next: OrganisationForm) => void;
  forEntreprise: boolean;
  // « Mon entreprise » seulement : année de création et réseaux sociaux (pas dans le tunnel d'abonnement).
  extended?: boolean;
  // Une seule partie du formulaire, dans la carte qu'on modifie (30/12/2026). Absent : tout le formulaire.
  section?: OrganisationSection;
  // Entreprise vérifiée : nom verrouillé, et avertissement si le domaine du site change (perte du badge).
  verifiedDomain?: string | null;
}) {
  const [matches, setMatches] = useState<CompanyMatch[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const seq = useRef(0);
  const nameLocked = verifiedDomain !== null;
  const show = (s: OrganisationSection) => !section || section === s;

  // Recherche dans l'annuaire Telemo, 450 ms après la dernière frappe (nom, RCCM ou NIF).
  useEffect(() => {
    if (!query || query.trim().length < 3 || dismissed || nameLocked || (section && section !== "about")) {
      setMatches([]);
      return;
    }
    const id = ++seq.current;
    const timer = setTimeout(() => {
      lookupCompanies(query.trim())
        .then((found) => {
          if (id === seq.current) setMatches(found);
        })
        .catch(() => undefined);
    }, 450);
    return () => clearTimeout(timer);
  }, [query, dismissed, nameLocked, section]);

  function set<K extends keyof OrganisationForm>(
    key: K,
    value: OrganisationForm[K],
  ) {
    onChange({ ...org, [key]: value });
  }

  // « C'est mon entreprise » : complète sans écraser ce que la personne a déjà tapé (sauf le nom, repris tel quel).
  function pick(m: CompanyMatch) {
    onChange({
      ...org,
      name: m.name,
      registrationNumber: org.registrationNumber.trim() || m.regNumber,
      nif: org.nif.trim() || m.nif || "",
      // Un fournisseur de l'annuaire Telemo est une entreprise (sauf nature déjà choisie autrement).
      nature: org.nature || "entreprise",
      orgType:
        org.orgType ||
        (m.orgType && m.orgType !== "association" ? m.orgType : ""),
      website: org.website.trim() || m.website || "",
    });
    setDismissed(true);
  }

  const cities = org.cityRegion ? (CITIES[org.cityRegion] ?? []) : [];
  const optional = !forEntreprise;

  return (
    <div className={`grid gap-4 sm:grid-cols-2 ${section ? "lg:grid-cols-1 lg:[&>*]:col-span-1" : ""}`}>
      {show("about") && (<>
      <div className="sm:col-span-2">
        <Field id="orgName" label="Nom de l'organisation">
          {nameLocked ? (
            <>
              <p id="orgName" className="flex items-center gap-2 rounded-md border border-line bg-surface px-4 py-3 text-[15px] font-semibold text-ink">
                <Lock className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
                <span className="min-w-0 break-words">{org.name}</span>
              </p>
              <p className="mt-1 text-xs text-ink-soft">
                Nom vérifié. Pour le changer : <a href="mailto:contact@aomakity.com" className="font-semibold text-lime-deep hover:underline">contact@aomakity.com</a>
              </p>
            </>
          ) : (
          <input
            id="orgName"
            maxLength={120}
            value={org.name}
            autoComplete="organization"
            onChange={(e) => {
              set("name", e.target.value);
              setDismissed(false);
              setQuery(e.target.value);
            }}
            className={INPUT_CLASS}
          />
          )}
        </Field>
        {matches.length > 0 && !dismissed && (
          <div
            role="region"
            aria-label="Entreprises trouvées"
            className="mt-2 rounded-xl border border-lime/40 bg-lime/5 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-ink">
                C'est l'une de ces entreprises ?
              </p>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="-m-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft hover:bg-line hover:text-ink"
                aria-label="Ce n'est aucune d'elles"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-0.5 text-xs text-ink-soft">
              Trouvées dans l'annuaire des fournisseurs de Telemo. Choisis la
              tienne pour remplir le formulaire.
            </p>
            <ul className="mt-2 space-y-1.5">
              {matches.map((m) => (
                <li key={m.regNumber}>
                  <button
                    type="button"
                    onClick={() => pick(m)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-line bg-white px-3 py-2 text-left hover:border-lime"
                  >
                    <Building2
                      className="h-5 w-5 shrink-0 text-lime-deep"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {m.name}
                      </span>
                      <span className="block truncate text-xs text-ink-soft">
                        RCCM {m.regNumber}
                        {m.city ? ` · ${m.city}` : ""}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-lime-deep">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      La mienne
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className={org.nature === "entreprise" ? "" : "sm:col-span-2"}>
        <Field id="orgNature" label="Type d'organisation">
          <select
            id="orgNature"
            value={org.nature}
            onChange={(e) =>
              onChange({
                ...org,
                nature: e.target.value,
                orgType: e.target.value === "entreprise" ? org.orgType : "",
              })
            }
            className={INPUT_CLASS}
          >
            <option value="">Choisir</option>
            {NATURES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {org.nature === "entreprise" && (
        <Field id="orgType" label="Forme juridique (OHADA)">
          <select
            id="orgType"
            value={org.orgType}
            onChange={(e) => set("orgType", e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Choisir</option>
            {ENTREPRISE_FORMS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field
        id="orgSector"
        label="Secteurs d'activité"
        optional={optional}
        hint="Tu peux en choisir plusieurs. Le premier de la liste est le principal ; si tu le décoches, le suivant le devient."
      >
        <MultiDropdown
          id="orgSector"
          label="Secteurs d'activité de l'organisation"
          placeholder="Choisir mes secteurs"
          noun="secteurs"
          firstBadge="principal"
          compact
          values={org.sectors}
          options={SECTORS.map((s) => ({ value: s, label: s }))}
          onChange={(values) => set("sectors", values)}
        />
      </Field>
      <Field id="orgSize" label="Nombre d'employés" optional={optional}>
        <select
          id="orgSize"
          value={org.companySize}
          onChange={(e) => set("companySize", e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">Choisir</option>
          {COMPANY_SIZES.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          {LEGACY_COMPANY_SIZES.filter((o) => o.value === org.companySize).map(
            (o) => (
              <option key={o.value} value={o.value}>
                {o.label} (ancienne tranche)
              </option>
            ),
          )}
        </select>
      </Field>
      {extended && (
        <>
          <Field
            id="orgYear"
            label="Année de création"
            optional
            hint="Beaucoup d'appels d'offres demandent un nombre minimum d'années d'expérience."
          >
            <input
              id="orgYear"
              inputMode="numeric"
              maxLength={4}
              value={org.foundedYear}
              placeholder="2018"
              onChange={(e) =>
                set(
                  "foundedYear",
                  e.target.value.replace(/\D/g, "").slice(0, 4),
                )
              }
              className={INPUT_CLASS}
            />
          </Field>
          <div className="hidden sm:block" aria-hidden="true" />
        </>
      )}
      <Field id="orgRegion" label="Région du siège" optional={optional}>
        <select
          id="orgRegion"
          value={org.cityRegion}
          onChange={(e) =>
            onChange({ ...org, cityRegion: e.target.value, city: "" })
          }
          className={INPUT_CLASS}
        >
          <option value="">Choisir</option>
          {REGIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </Field>
      <Field
        id="orgCity"
        label={
          org.cityRegion === "Conakry" ? "Commune du siège" : "Ville du siège"
        }
        optional={optional}
      >
        <select
          id="orgCity"
          value={org.city}
          disabled={!org.cityRegion}
          onChange={(e) => set("city", e.target.value)}
          className={`${INPUT_CLASS} disabled:opacity-50`}
        >
          <option value="">Choisir</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>

      </>)}

      {show("ids") && (<>
      {!section && (
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-ink-soft sm:col-span-2">Identifiants officiels</p>
      )}
      <Field id="orgReg" label="Numéro RCCM" optional={optional}>
        <input
          id="orgReg"
          maxLength={40}
          value={org.registrationNumber}
          placeholder="GN.TCC.2024.B.01234"
          onChange={(e) => set("registrationNumber", e.target.value)}
          onBlur={(e) => {
            if (e.target.value.trim().length >= 6) {
              setDismissed(false);
              setQuery(e.target.value);
            }
          }}
          className={INPUT_CLASS}
        />
      </Field>
      <Field id="orgNif" label="NIF" optional={optional}>
        <input
          id="orgNif"
          maxLength={24}
          inputMode="text"
          value={org.nif}
          placeholder="123456789"
          onChange={(e) => set("nif", e.target.value)}
          className={INPUT_CLASS}
        />
      </Field>
      </>)}

      {show("contact") && (<>
      <Field
        id="orgEmail"
        label="Email professionnel"
        optional={optional}
        hint="L'adresse que tu utilises pour ton activité."
      >
        <input
          id="orgEmail"
          type="email"
          inputMode="email"
          maxLength={200}
          value={org.proEmail}
          onChange={(e) => set("proEmail", e.target.value)}
          className={INPUT_CLASS}
        />
      </Field>
      <Field
        id="orgWeb"
        label="Site web"
        hint="Obligatoire pour faire vérifier ton entreprise."
      >
        <input
          id="orgWeb"
          type="url"
          inputMode="url"
          maxLength={200}
          value={org.website}
          onChange={(e) => set("website", e.target.value)}
          placeholder="www.exemple.com"
          className={INPUT_CLASS}
        />
        {isSocialPage(org.website) && (
          <p role="alert" className="mt-2 flex gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Indique le site de ton entreprise : une page de réseau social ne permet pas la vérification.</span>
          </p>
        )}
        {verifiedDomain && siteDomain(org.website) !== verifiedDomain && (
          <p role="alert" className="mt-2 flex gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Ton badge est lié à {verifiedDomain}. Avec un autre site, tu devras refaire la vérification.</span>
          </p>
        )}
      </Field>

      {extended && (
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-ink-soft sm:col-span-2">
          Réseaux sociaux (facultatif)
        </p>
      )}
      {extended &&
        SOCIAL_NETWORKS.map((n) => (
          <Field key={n.key} id={`orgSocial-${n.key}`} label={n.label}>
            <input
              id={`orgSocial-${n.key}`}
              type="url"
              inputMode="url"
              maxLength={200}
              value={org.socialLinks[n.key] ?? ""}
              placeholder={n.placeholder}
              onChange={(e) =>
                set("socialLinks", {
                  ...org.socialLinks,
                  [n.key]: e.target.value,
                })
              }
              className={INPUT_CLASS}
            />
          </Field>
        ))}

      </>)}

      {forEntreprise && (
        <div className="sm:col-span-2">
          <Field id="orgBilling" label="Personne à facturer">
            <input
              id="orgBilling"
              maxLength={120}
              value={org.billingName}
              onChange={(e) => set("billingName", e.target.value)}
              className={INPUT_CLASS}
            />
          </Field>
        </div>
      )}
    </div>
  );
}
