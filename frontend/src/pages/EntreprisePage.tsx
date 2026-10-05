import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Check, LoaderCircle, Lock } from "lucide-react";
import { Frame } from "../lib/embedded";
import ImageUploader from "../components/ImageUploader";
import { fetchMyProfile, fetchOrganisation, rememberNext, saveOrganisation, type MyProfile, type OrganisationForm } from "../lib/api";
import { CITIES, COMPANY_SIZES, ORG_TYPES, REGIONS, SECTORS } from "../lib/profileOptions";

// « Mon entreprise » (05/10/2026, demande de Kevin) : page dédiée pour voir et corriger le profil Organisation
// après coup — jusqu'ici ce formulaire n'existait que dans le tunnel d'abonnement (/abonnement), caché une fois
// le profil marqué complet (profile_completed_at posé). Un compte passé à Entreprise sans vraiment remplir ce
// formulaire (ex. upgrade de test) garde alors un nom provisoire (nom Google ou préfixe d'email) affiché partout
// dans l'espace connecté, sans aucun moyen de le corriger. Adresse /app/organisation (comme Mes messages, Mon
// abonnement…) : s'ouvre dans la 2e colonne de l'accueil sans changer d'interface (Frame, voir lib/embedded.tsx).
const EMPTY_ORG: OrganisationForm = {
  name: "",
  orgType: "",
  sector: "",
  cityRegion: "",
  city: "",
  companySize: "",
  registrationNumber: "",
  website: "",
  billingName: "",
};

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Locked() {
  return (
    <div className="mt-8 rounded-xl border border-line bg-white p-6 text-center">
      <Lock className="mx-auto h-8 w-8 text-lime" aria-hidden="true" />
      <p className="mt-3 font-head text-xl font-bold text-ink">Réservé au forfait Entreprise</p>
      <p className="mt-1.5 text-ink-soft">Le profil Organisation (nom, secteur, siège, logo…) n'existe que pour les comptes au forfait Entreprise.</p>
      <a href="/abonnement?plan=entreprise" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-lime px-5 text-sm font-bold text-darker hover:opacity-90">
        Passer au forfait Entreprise
      </a>
    </div>
  );
}

export default function EntreprisePage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [org, setOrg] = useState<OrganisationForm>(EMPTY_ORG);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const profile = await fetchMyProfile();
        if (cancelled) return;
        if (!profile) {
          rememberNext("/app/organisation");
          navigate("/inscription", { replace: true });
          return;
        }
        setMe(profile);
        setLogo(profile.companyLogoUrl);
        if (profile.plan !== "entreprise") {
          setDenied(true);
          setReady(true);
          return;
        }
        const { form } = await fetchOrganisation();
        if (cancelled) return;
        setOrg(form);
        setReady(true);
      } catch {
        if (!cancelled) {
          setError("Impossible de charger ton profil d'entreprise. Réessaie dans un instant.");
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function problem(): string | null {
    if (!org.name.trim()) return "Indique le nom de ton organisation.";
    if (!org.orgType) return "Choisis le type d'organisation.";
    if (!org.sector) return "Choisis le secteur principal.";
    if (!org.cityRegion || !org.city) return "Choisis la région, puis la ville du siège.";
    if (!org.companySize) return "Indique le nombre d'employés.";
    if (!org.billingName.trim()) return "Indique le nom de la personne à facturer.";
    return null;
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const p = problem();
    if (p) {
      setError(p);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveOrganisation(org);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer. Réessaie dans un instant.");
    } finally {
      setSaving(false);
    }
  }

  const cities = org.cityRegion ? (CITIES[org.cityRegion] ?? []) : [];

  return (
    <Frame
      outerClass="min-h-screen bg-[#fafbf8]"
      header={
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
            <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
              AOMakity<span className="text-lime">.</span>
            </a>
            <a href="/app" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour
            </a>
          </div>
        </header>
      }
      mainClass="mx-auto max-w-3xl space-y-5 px-5 pb-24 pt-8 sm:pt-12"
    >
        <h1 className="font-head text-3xl font-bold text-ink">Mon entreprise</h1>
        <p className="text-ink-soft">Le nom, le secteur, le siège et le logo de ton organisation — affichés dans ton espace AOMakity et utilisés pour tes factures.</p>

        {!ready && (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}

        {ready && denied && <Locked />}

        {ready && !denied && me && (
          <>
            <ImageUploader
              target="logo"
              label="Logo de ton entreprise"
              hint="Il apparaît à la place de ta photo dans ton espace AOMakity. Recadré au carré : choisis une image bien centrée."
              initial={<Building2 className="h-10 w-10 text-white/70" aria-hidden="true" />}
              url={logo}
              onChange={setLogo}
            />

            <form onSubmit={handleSave} noValidate className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
              <h2 className="font-head text-xl font-bold text-ink">Décris ton organisation</h2>
              <p className="mt-1 text-sm text-ink-soft">L'immatriculation et le site web sont facultatifs.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field id="orgName" label="Nom de l'organisation">
                    <input id="orgName" maxLength={120} value={org.name} onChange={(e) => setOrg({ ...org, name: e.target.value })} className={INPUT_CLASS} />
                  </Field>
                </div>
                <Field id="orgType" label="Type d'organisation">
                  <select id="orgType" value={org.orgType} onChange={(e) => setOrg({ ...org, orgType: e.target.value })} className={INPUT_CLASS}>
                    <option value="">Choisir</option>
                    {ORG_TYPES.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </Field>
                <Field id="orgSector" label="Secteur principal">
                  <select id="orgSector" value={org.sector} onChange={(e) => setOrg({ ...org, sector: e.target.value })} className={INPUT_CLASS}>
                    <option value="">Choisir</option>
                    {SECTORS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field id="orgRegion" label="Région du siège">
                  <select id="orgRegion" value={org.cityRegion} onChange={(e) => setOrg({ ...org, cityRegion: e.target.value, city: "" })} className={INPUT_CLASS}>
                    <option value="">Choisir</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </Field>
                <Field id="orgCity" label={org.cityRegion === "Conakry" ? "Commune du siège" : "Ville du siège"}>
                  <select id="orgCity" value={org.city} disabled={!org.cityRegion} onChange={(e) => setOrg({ ...org, city: e.target.value })} className={`${INPUT_CLASS} disabled:opacity-50`}>
                    <option value="">Choisir</option>
                    {cities.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field id="orgSize" label="Nombre d'employés">
                  <select id="orgSize" value={org.companySize} onChange={(e) => setOrg({ ...org, companySize: e.target.value })} className={INPUT_CLASS}>
                    <option value="">Choisir</option>
                    {COMPANY_SIZES.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </Field>
                <Field id="orgBilling" label="Personne à facturer">
                  <input id="orgBilling" maxLength={120} value={org.billingName} onChange={(e) => setOrg({ ...org, billingName: e.target.value })} className={INPUT_CLASS} />
                </Field>
                <Field id="orgReg" label="Numéro d'immatriculation (facultatif)">
                  <input id="orgReg" maxLength={60} value={org.registrationNumber} onChange={(e) => setOrg({ ...org, registrationNumber: e.target.value })} className={INPUT_CLASS} />
                </Field>
                <Field id="orgWeb" label="Site web (facultatif)">
                  <input id="orgWeb" type="url" inputMode="url" maxLength={200} value={org.website} onChange={(e) => setOrg({ ...org, website: e.target.value })} placeholder="www.exemple.com" className={INPUT_CLASS} />
                </Field>
              </div>

              {error && (
                <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              {saved && !error && (
                <p role="status" className="mt-4 flex items-center gap-2 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                  <Check className="h-4 w-4 text-lime" aria-hidden="true" /> Enregistré.
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
              >
                {saving ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement
                  </>
                ) : (
                  "Enregistrer"
                )}
              </button>
            </form>
          </>
        )}
    </Frame>
  );
}
