import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  Compass,
  LoaderCircle,
  MapPin,
  Sparkles,
  Tag,
  SlidersHorizontal,
  Target,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import step1Image from "../assets/profil/step1.webp";
import step2Image from "../assets/profil/step2.webp";
import step3Image from "../assets/profil/step3.webp";
import dirigeantImage from "../assets/entreprise/dirigeant.webp";
import OrganisationFields from "../components/OrganisationFields";
import Button from "../components/Button";
import {
  EMPTY_ORGANISATION,
  fetchMatchCount,
  fetchOrganisation,
  saveOrganisation,
  fetchTenders,
  fetchTenderCount,
  fetchMyProfile,
  submitProfile,
  takeNext,
  type MyProfile,
  type OrganisationForm,
  type Plan,
  type TenderCard,
  type ProfileForm,
} from "../lib/api";
import {
  CITIES,
  EXPERIENCES,
  JOB_ROLES,
  MARKET_SIZES,
  MARKET_TYPES,
  REFERRAL_SOURCES,
  REGIONS,
  SECTORS,
  USAGE_MODES,
  type Option,
} from "../lib/profileOptions";
import { organisationProblem } from "../lib/organisation";

// Formulaire de profil en trois écrans, puis « Ton entreprise » (13/10/2026, facultative : bouton Passer), puis
// annonce de fin selon le forfait (docs/formulaire-profil.md et docs/annonces-onboarding.md). Toutes les valeurs sont revalidées côté serveur (workers/user/src/onboarding.ts).

export const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";
const SUBMIT_CLASS =
  "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

// Photo du volet gauche (desktop) et du bandeau (mobile) par étape ; l'écran de fin reprend la vue de nuit.
// `focus` = point d'intérêt (visages) pour le recadrage du bandeau mobile, qui n'affiche qu'une bande.
type Step = 1 | 2 | 3 | 4 | 5;
const STEP_IMAGES: Record<Step, { src: string; focus: string }> = {
  1: { src: step1Image, focus: "50% 30%" },
  2: { src: step2Image, focus: "50% 32%" },
  3: { src: step3Image, focus: "50% 40%" },
  4: { src: dirigeantImage, focus: "50% 22%" },
  5: { src: step3Image, focus: "50% 40%" },
};

// Contenu du volet gauche (desktop) et du bandeau (mobile), par étape.
const STEP_INFO: Record<1 | 2 | 3 | 4, { icon: LucideIcon; title: string; text: string }> = {
  1: {
    icon: UserRound,
    title: "Faisons connaissance",
    text: "Quelques informations pour que AOMakity te parle comme à un professionnel de ton métier.",
  },
  2: {
    icon: Target,
    title: "Les bons appels d'offres, sans bruit",
    text: "Secteurs, régions, types de marché : on ne te montre que ce qui te concerne.",
  },
  3: {
    icon: SlidersHorizontal,
    title: "Des recommandations plus justes",
    text: "Plus on te connaît, plus les appels d'offres proposés te correspondent.",
  },
  4: {
    icon: Building2,
    title: "Ton entreprise sur AOMakity",
    text: "Renseigne ton entreprise : ses identifiants officiels serviront à faire vérifier sa page. Tu peux aussi le faire plus tard.",
  },
};

const HAS_ORG_OPTIONS: Option[] = [
  { value: "oui", label: "Oui, je la renseigne maintenant" },
  { value: "non", label: "Non, je n'ai pas d'entreprise" },
];

const EMPTY: ProfileForm = {
  firstName: "",
  lastName: "",
  jobRole: "",
  usageMode: "",
  sectors: [],
  regions: [],
  allRegions: false,
  marketTypes: [],
  marketSize: "",
  experience: "",
  cityRegion: "",
  city: "",
  freeDescription: "",
  whatsappNumber: "",
  referralSource: "",
};

const FREE_DESCRIPTION_MAX = 150;

export function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function Fieldset({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-[15px] font-semibold text-ink">{legend}</legend>
      {hint && <p className="mt-0.5 text-[13px] text-ink-soft">{hint}</p>}
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

const OPTION_BASE =
  "cursor-pointer rounded-lg border text-left transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/30";
const OPTION_ON = "border-lime bg-lime/10 text-ink shadow-[0_0_0_1px_var(--color-lime)]";
const OPTION_OFF = "border-line bg-white text-ink-soft hover:border-lime/60 hover:text-ink";

export function Chips({
  options,
  selected,
  onToggle,
  disabled = false,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onToggle(option)}
            className={`${OPTION_BASE} inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 text-sm font-semibold ${on ? OPTION_ON : OPTION_OFF}`}
          >
            {on && <Check className="h-4 w-4 text-lime" strokeWidth={3} aria-hidden="true" />}
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function Choice({ options, value, onChange }: { options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <div role="radiogroup" className="grid gap-2">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={`${OPTION_BASE} flex min-h-12 items-center gap-3 px-4 py-2.5 text-sm font-semibold ${on ? OPTION_ON : OPTION_OFF}`}
          >
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-lime bg-lime" : "border-line"}`}
            >
              {on && <span className="h-2 w-2 rounded-full bg-white" />}
            </span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

// Pastille d'étape affichée au-dessus du titre (visible surtout sur mobile, où le volet gauche disparaît).
function StepBadge({ n }: { n: 1 | 2 | 3 | 4 }) {
  const Icon = STEP_INFO[n].icon;
  return (
    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-lime/15 ring-1 ring-lime/30">
      <Icon className="h-5 w-5 text-lime" aria-hidden="true" />
    </span>
  );
}

export default function ProfilPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [hasOrg, setHasOrg] = useState("");
  const [org, setOrg] = useState<OrganisationForm>(EMPTY_ORGANISATION);
  const [form, setForm] = useState<ProfileForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const [totalTenders, setTotalTenders] = useState<number | null>(null);
  const [preview, setPreview] = useState<TenderCard[]>([]);
  // Destination mémorisée avant /inscription puis /profil (ex. /abonnement?plan=entreprise&promo=XXXX) — bug
  // trouvé le 12/10/2026 (lien promotionnel donné à un consultant, perdu en route) : takeNext() était déjà appelé
  // dans handleNext ci-dessous, mais son résultat jeté ; le bouton de l'écran de fin pointait en dur vers
  // /abonnement?plan=pro, qui ignorait aussi bien le forfait demandé que le code promo. Gardé ici pour que le
  // bouton de ProfileDone s'en serve, à la place du lien générique.
  const [continueHref, setContinueHref] = useState<string | null>(null);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  // Nombre d'AO correspondant au profil (seule donnée chiffrée de l'écran de fin : jamais inventée).
  async function loadCount(sectors: string[], regions: string[], types: string[]) {
    try {
      setMatchCount(await fetchMatchCount(sectors, regions, types));
    } catch {
      setMatchCount(null);
    }
    // Aperçu : les 3 premiers AO qui correspondent (vrais résultats, jamais inventés). Échec silencieux.
    try {
      const result = await fetchTenders(1, 3, { sectors, regions, marketTypes: types });
      setPreview(result.tenders);
    } catch {
      setPreview([]);
    }
  }

  useEffect(() => {
    fetchTenderCount().then(setTotalTenders).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (!profile) {
          navigate("/inscription", { replace: true });
          return;
        }
        setMe(profile);
        // Prénom et nom déjà connus (compte Google) : le formulaire est prérempli, la personne peut les corriger.
        setForm((f) => ({ ...f, firstName: f.firstName || profile.fullFirstName || "", lastName: f.lastName || profile.lastName || "" }));
        if (profile.profileCompleted) {
          setStep(5);
          void loadCount(profile.sectors, profile.regions, profile.marketTypes);
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Impossible de charger ton profil. Vérifie ta connexion et réessaie.");
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const cities = form.cityRegion ? (CITIES[form.cityRegion] ?? []) : [];

  function validate(current: number): string | null {
    if (current === 1) {
      if (!form.firstName.trim() || !form.lastName.trim()) return "Ton prénom et ton nom sont nécessaires pour continuer.";
      if (!form.jobRole) return "Choisis ta fonction.";
      if (!form.usageMode) return "Dis-nous pourquoi tu utilises AOMakity.";
    }
    if (current === 2) {
      if (form.sectors.length === 0) return "Choisis au moins un secteur.";
      if (!form.allRegions && form.regions.length === 0) return "Choisis au moins une région ou « Toute la Guinée ».";
      if (form.marketTypes.length === 0) return "Choisis au moins un type de marché.";
    }
    if (current === 3) {
      if (!form.marketSize) return "Choisis la taille de marché qui te convient.";
      if (!form.experience) return "Indique ton expérience des marchés publics.";
      if (!form.cityRegion || !form.city) return "Choisis ta région, puis ta ville.";
      if (!form.referralSource) return "Dis-nous comment tu as connu AOMakity.";
    }
    return null;
  }

  async function handleNext(e: FormEvent) {
    e.preventDefault();
    const problem = validate(step);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    if (step < 3) {
      setStep((step + 1) as 2 | 3);
      window.scrollTo({ top: 0 });
      return;
    }
    setSaving(true);
    try {
      await submitProfile(form);
      // Récupère ET efface la destination mémorisée (le bouton de l'annonce de fin s'en sert) ; un retour en arrière
      // depuis l'étape entreprise repasse ici, où takeNext() ne renverrait plus rien : on garde la première valeur.
      const next = takeNext();
      if (next) setContinueHref(next);
      const regions = form.allRegions ? REGIONS : form.regions;
      await loadCount(form.sectors, regions, form.marketTypes);
      const refreshed = await fetchMyProfile();
      setMe(refreshed ?? me);
      // Entreprise déjà renseignée (ex. retour en arrière) : on la montre telle quelle.
      const existing = await fetchOrganisation().catch(() => null);
      if (existing?.complete) {
        setOrg(existing.form);
        setHasOrg("oui");
      }
      setStep(4);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer pour le moment. Vérifie ta connexion et réessaie.");
    } finally {
      setSaving(false);
    }
  }

  function finishOnboarding() {
    setError(null);
    setStep(5);
    window.scrollTo({ top: 0 });
  }

  async function handleOrganisation(e: FormEvent) {
    e.preventDefault();
    if (hasOrg !== "oui") {
      finishOnboarding();
      return;
    }
    const problem = organisationProblem(org, false);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      await saveOrganisation(org);
      finishOnboarding();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer ton entreprise. Réessaie dans un instant.");
    } finally {
      setSaving(false);
    }
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
      </div>
    );
  }

  const info = step === 5 ? null : STEP_INFO[step];

  return (
    <div className="flex min-h-screen bg-white">
      {/* Volet gauche (desktop) : identité + message de l'étape */}
      <aside className="relative hidden w-5/12 max-w-xl shrink-0 overflow-hidden lg:sticky lg:top-0 lg:block lg:h-screen">
        {([1, 2, 3, 4] as const).map((n) => (
          <img
            key={n}
            src={STEP_IMAGES[n].src}
            alt=""
            fetchPriority={n === 1 ? "high" : undefined}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${(step === 5 ? 3 : step) === n ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-darker via-darker/70 to-darker/10" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <span className="font-head text-2xl font-bold text-white drop-shadow">
            AOMakity<span className="text-lime">.</span>
          </span>
          <div>
            <div key={step} className="animate-step-in">
              {info ? (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-lime/20 ring-1 ring-lime/40 backdrop-blur-sm">
                    <info.icon className="h-6 w-6 text-lime" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 font-head text-3xl font-bold leading-tight text-white">{info.title}</h2>
                  <p className="mt-3 max-w-sm text-[17px] leading-relaxed text-white/80">{info.text}</p>
                </>
              ) : (
                <h2 className="font-head text-3xl font-bold leading-tight text-white">
                  Ne rate plus jamais un <span className="italic text-lime">appel d'offres</span> en Guinée
                </h2>
              )}
            </div>
            <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-6">
              {[
                [totalTenders !== null ? String(totalTenders) : "—", "appels d'offres suivis"],
                ["4", "sources collectées"],
                ["8", "régions couvertes"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="sr-only">{label}</dt>
                  <dd className="font-head text-3xl font-bold text-lime">{value}</dd>
                  <dd className="mt-0.5 text-xs text-white/70">{label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-[#fafbf8]">
        {/* Bandeau mobile : garde l'identité visuelle quand le volet gauche disparaît */}
        <div className="relative h-40 overflow-hidden lg:hidden">
          <img
            src={STEP_IMAGES[step].src}
            alt=""
            style={{ objectPosition: STEP_IMAGES[step].focus }}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-darker/90 via-darker/35 to-darker/10" />
          <div className="relative flex h-full items-end justify-between px-5 pb-4">
            <span className="font-head text-xl font-bold text-white">
              AOMakity<span className="text-lime">.</span>
            </span>
            {step < 5 && <span className="text-xs font-semibold uppercase tracking-wide text-white/80">Étape {step} sur 4</span>}
          </div>
        </div>

        <main className="mx-auto w-full max-w-lg flex-1 px-5 pb-10 pt-6 sm:px-6 sm:pb-16 sm:pt-12">
          <div className="min-h-11">
            {step > 1 && step < 5 && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((step - 1) as 1 | 2 | 3);
                }}
                className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Retour
              </button>
            )}
          </div>

          {step < 5 && (
            <div className="mt-2" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label={`Étape ${step} sur 4`}>
              <p className="hidden text-xs font-semibold uppercase tracking-wide text-ink-soft lg:block">Étape {step} sur 4</p>
              <div className="mt-2 flex gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${n <= step ? "bg-lime" : "bg-line"}`} />
                ))}
              </div>
            </div>
          )}

          <div className={step < 5 ? "mt-6 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-8" : "mt-2"}>
            <div key={step} className="animate-step-in">
        {step === 1 && (
          <form onSubmit={handleNext} className="space-y-6" noValidate>
            <div>
              <StepBadge n={1} />
              <h1 className="mt-4 font-head text-[28px] font-bold leading-tight text-ink">Qui es-tu ?</h1>
              <p className="mt-1.5 text-sm text-ink-soft">Quelques informations pour personnaliser AOMakity.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="firstName" className="text-sm font-semibold text-ink">Prénom</label>
                <input id="firstName" autoComplete="given-name" maxLength={60} value={form.firstName} onChange={(e) => update("firstName", e.target.value)} className={`${INPUT_CLASS} mt-1.5`} />
              </div>
              <div>
                <label htmlFor="lastName" className="text-sm font-semibold text-ink">Nom</label>
                <input id="lastName" autoComplete="family-name" maxLength={60} value={form.lastName} onChange={(e) => update("lastName", e.target.value)} className={`${INPUT_CLASS} mt-1.5`} />
              </div>
            </div>
            <Fieldset legend="Quelle est ta fonction ?">
              <Choice options={JOB_ROLES} value={form.jobRole} onChange={(v) => update("jobRole", v)} />
            </Fieldset>
            <Fieldset legend="Tu utilises AOMakity pour…">
              <Choice options={USAGE_MODES} value={form.usageMode} onChange={(v) => update("usageMode", v)} />
            </Fieldset>
            <div className="sticky bottom-0 z-10 -mx-5 space-y-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
              <ErrorMessage message={error} />
              <button type="submit" className={SUBMIT_CLASS}>
                Continuer
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleNext} className="space-y-7" noValidate>
            <div>
              <StepBadge n={2} />
              <h1 className="mt-4 font-head text-[28px] font-bold leading-tight text-ink">Que cherches-tu ?</h1>
              <p className="mt-1.5 text-sm text-ink-soft">
                Tes choix servent à te proposer les bons appels d'offres. Avec Pro, tes alertes portent sur 3 secteurs et 2 régions ; tes autres choix restent enregistrés.
              </p>
            </div>
            <Fieldset legend="Quels secteurs t'intéressent ?" hint="Tu peux en choisir plusieurs.">
              <Chips options={SECTORS} selected={form.sectors} onToggle={(v) => update("sectors", toggle(form.sectors, v))} />
            </Fieldset>
            <Fieldset legend="Dans quelles régions peux-tu travailler ?" hint="Les appels d'offres nationaux sont toujours inclus.">
              <div className="space-y-2">
                <button
                  type="button"
                  aria-pressed={form.allRegions}
                  onClick={() => update("allRegions", !form.allRegions)}
                  className={`min-h-11 cursor-pointer rounded-md border px-3.5 py-2 text-sm font-semibold transition-colors ${
                    form.allRegions ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime/60 hover:text-ink"
                  }`}
                >
                  Toute la Guinée
                </button>
                <Chips options={REGIONS} selected={form.allRegions ? REGIONS : form.regions} disabled={form.allRegions} onToggle={(v) => update("regions", toggle(form.regions, v))} />
              </div>
            </Fieldset>
            <Fieldset legend="Quels types de marché vises-tu ?">
              <div className="grid gap-2">
                {MARKET_TYPES.map((type) => {
                  const on = form.marketTypes.includes(type.value);
                  return (
                    <button
                      key={type.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update("marketTypes", toggle(form.marketTypes, type.value))}
                      className={`min-h-11 cursor-pointer rounded-md border px-4 py-2.5 text-left transition-colors ${
                        on ? "border-lime bg-lime/15" : "border-line bg-white hover:border-lime/60"
                      }`}
                    >
                      <span className="block text-sm font-semibold text-ink">{type.label}</span>
                      <span className="block text-xs text-ink-soft">{type.hint}</span>
                    </button>
                  );
                })}
              </div>
            </Fieldset>
            <div className="sticky bottom-0 z-10 -mx-5 space-y-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
              <ErrorMessage message={error} />
              <button type="submit" className={SUBMIT_CLASS}>
                Continuer
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleNext} className="space-y-6" noValidate>
            <div>
              <StepBadge n={3} />
              <h1 className="mt-4 font-head text-[28px] font-bold leading-tight text-ink">Pour affiner</h1>
              <p className="mt-1.5 text-sm text-ink-soft">Dernière étape : elle rend tes recommandations plus précises.</p>
            </div>
            <Fieldset legend="Quelle taille de marché te convient ?">
              <Choice options={MARKET_SIZES} value={form.marketSize} onChange={(v) => update("marketSize", v)} />
            </Fieldset>
            <Fieldset legend="Ton expérience des marchés publics ?">
              <Choice options={EXPERIENCES} value={form.experience} onChange={(v) => update("experience", v)} />
            </Fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cityRegion" className="text-sm font-semibold text-ink">Ta région</label>
                <select
                  id="cityRegion"
                  value={form.cityRegion}
                  onChange={(e) => setForm((f) => ({ ...f, cityRegion: e.target.value, city: "" }))}
                  className={`${INPUT_CLASS} mt-1.5`}
                >
                  <option value="">Choisir</option>
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="city" className="text-sm font-semibold text-ink">{form.cityRegion === "Conakry" ? "Ta commune" : "Ta ville"}</label>
                <select id="city" value={form.city} disabled={!form.cityRegion} onChange={(e) => update("city", e.target.value)} className={`${INPUT_CLASS} mt-1.5 disabled:opacity-50`}>
                  <option value="">Choisir</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="freeDescription" className="text-sm font-semibold text-ink">
                En une phrase, que fais-tu ou vends-tu ? <span className="font-normal text-ink-soft">(facultatif)</span>
              </label>
              <input
                id="freeDescription"
                maxLength={FREE_DESCRIPTION_MAX}
                value={form.freeDescription}
                onChange={(e) => update("freeDescription", e.target.value)}
                placeholder="Ex. : je fournis du matériel informatique aux administrations"
                className={`${INPUT_CLASS} mt-1.5`}
              />
              <p className="mt-1 text-right text-xs text-ink-soft">{form.freeDescription.length}/{FREE_DESCRIPTION_MAX}</p>
            </div>
            <div>
              <label htmlFor="whatsapp" className="text-sm font-semibold text-ink">
                Ton numéro WhatsApp <span className="font-normal text-ink-soft">(facultatif)</span>
              </label>
              <input id="whatsapp" type="tel" inputMode="tel" autoComplete="tel" value={form.whatsappNumber} onChange={(e) => update("whatsappNumber", e.target.value)} placeholder="+224 6XX XX XX XX" className={`${INPUT_CLASS} mt-1.5`} />
            </div>
            <Fieldset legend="Comment as-tu connu AOMakity ?">
              <Choice options={REFERRAL_SOURCES} value={form.referralSource} onChange={(v) => update("referralSource", v)} />
            </Fieldset>
            <div className="sticky bottom-0 z-10 -mx-5 space-y-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
              <ErrorMessage message={error} />
              <button type="submit" disabled={saving} className={SUBMIT_CLASS}>
                {saving ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement
                  </>
                ) : (
                  <>
                    Continuer
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <form onSubmit={handleOrganisation} className="space-y-6" noValidate>
            <div>
              <StepBadge n={4} />
              <h1 className="mt-4 font-head text-[28px] font-bold leading-tight text-ink">Ton entreprise</h1>
              <p className="mt-1.5 text-sm text-ink-soft">
                Fais-tu partie d'une entreprise ou d'une organisation ? Tu pourras la compléter à tout moment dans « Mon entreprise ».
              </p>
            </div>
            <Choice
              options={HAS_ORG_OPTIONS}
              value={hasOrg}
              onChange={(v) => {
                setError(null);
                setHasOrg(v);
              }}
            />
            {hasOrg === "oui" && (
              <div className="border-t border-line pt-6">
                <OrganisationFields org={org} onChange={setOrg} forEntreprise={false} />
              </div>
            )}
            <div className="sticky bottom-0 z-10 -mx-5 space-y-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
              <ErrorMessage message={error} />
              <button type="submit" disabled={saving} className={SUBMIT_CLASS}>
                {saving ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Enregistrement
                  </>
                ) : hasOrg === "oui" ? (
                  "Enregistrer et terminer"
                ) : hasOrg === "non" ? (
                  "Terminer"
                ) : (
                  "Passer cette étape"
                )}
              </button>
              {hasOrg === "oui" && (
                <button
                  type="button"
                  onClick={finishOnboarding}
                  className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
                >
                  Passer cette étape
                </button>
              )}
            </div>
          </form>
        )}
            </div>

        {step === 5 && (
          <ProfileDone
            plan={me?.plan ?? "free"}
            firstName={me?.firstName ?? null}
            matchCount={matchCount}
            preview={preview}
            sectors={me?.sectors ?? form.sectors}
            regions={me?.regions ?? []}
            marketTypes={me?.marketTypes ?? form.marketTypes}
            continueHref={continueHref}
          />
        )}
          </div>
          {step === 5 && error && <div className="mt-6"><ErrorMessage message={error} /></div>}
        </main>
      </div>
    </div>
  );
}

// Annonce de fin de formulaire — textes de docs/annonces-onboarding.md §1. Vert forêt (#16211A) et vert lime
// (#7CB342), les deux couleurs de AOMakity. Les blocs apparaissent l'un après l'autre.
const FREE_FEATURES = ["Recherche dans tous les appels d'offres", "Résumés IA illimités", "Pas d'alertes"];
const PRO_FEATURES = ["Rapport quotidien par email", "3 secteurs et 2 régions suivis", "Appels d'offres nationaux inclus"];

function Reveal({ delay, className = "", children }: { delay: number; className?: string; children: ReactNode }) {
  return (
    <div className={`animate-rise ${className}`} style={{ ["--d" as string]: `${delay}ms` }}>
      {children}
    </div>
  );
}

function Pill({ children }: { children: string }) {
  return <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">{children}</span>;
}

function PreviewItem({ tender }: { tender: TenderCard }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-white p-4">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime/15">
        <Building2 className="h-4 w-4 text-lime" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{tender.title}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
          {tender.region && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {tender.region}
            </span>
          )}
          {tender.procurement_type && (
            <span className="inline-flex items-center gap-1">
              <Tag className="h-3 w-3" aria-hidden="true" />
              {tender.procurement_type}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}

function ProfileDone({
  plan,
  firstName,
  matchCount,
  preview,
  sectors,
  regions,
  marketTypes,
  continueHref,
}: {
  plan: Plan;
  firstName: string | null;
  matchCount: number | null;
  preview: TenderCard[];
  sectors: string[];
  regions: string[];
  marketTypes: string[];
  // Destination mémorisée (ex. /abonnement?plan=entreprise&promo=XXXX) : prioritaire sur le lien générique vers Pro.
  continueHref: string | null;
}) {
  const title = `Ton profil est prêt${firstName ? `, ${firstName}` : ""}`;
  const hasMatches = matchCount !== null && matchCount > 0;
  const chips = [sectors[0], regions[0], marketTypes[0]].filter((v): v is string => Boolean(v));
  const extra = sectors.length + regions.length + marketTypes.length - chips.length;

  let lead: string;
  if (plan === "pro") {
    lead = `Tes alertes portent sur ${sectors.slice(0, 3).join(", ")} et ${regions.slice(0, 2).join(", ")}. Les appels d'offres nationaux sont toujours inclus. Ton premier rapport arrive demain.`;
  } else if (plan === "entreprise") {
    lead = "Alertes instantanées, rapport quotidien et export CSV sont actifs pour tous tes secteurs et toutes tes régions.";
  } else if (matchCount === null) {
    lead = "Avec Free, tu peux chercher dans tous les appels d'offres collectés et lire leur résumé. Avec Pro, on te prévient chaque jour par email, sans que tu aies à chercher.";
  } else if (matchCount === 0) {
    lead = "Aucun appel d'offres actif ne correspond encore à ton profil, mais nous en collectons chaque jour. Avec Pro, on te prévient dès qu'il en arrive un.";
  } else {
    lead = `${matchCount === 1 ? "appel d'offres actif correspond" : "appels d'offres actifs correspondent"} à ce que tu cherches. Avec Free, tu ${matchCount === 1 ? "le retrouves" : "les retrouves"} en cherchant dans AOMakity. Avec Pro, on te prévient ${matchCount === 1 ? "dès qu'un nouveau arrive" : "chaque jour par email, sans que tu aies à chercher"}.`;
  }

  return (
    <div>
      <Reveal delay={0} className="text-center">
        <span className="animate-pop relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-darker shadow-[0_8px_28px_rgba(22,33,26,0.25)]">
          <span className="absolute inset-0 rounded-full ring-2 ring-lime/70" aria-hidden="true" />
          <Check className="h-9 w-9 text-lime" strokeWidth={3} aria-hidden="true" />
        </span>
        <h1 className="mt-6 font-head text-[30px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-1.5 text-ink-soft">Voici ce que AOMakity a déjà trouvé pour toi.</p>
      </Reveal>

      {/* Carte principale : le chiffre, en grand */}
      <Reveal delay={150} className="mt-7">
        <div className="relative overflow-hidden rounded-2xl bg-darker p-6 text-white shadow-[0_14px_40px_rgba(22,33,26,0.22)] sm:p-7">
          <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-lime/25 blur-3xl" aria-hidden="true" />
          {hasMatches && plan === "free" ? (
            <>
              <p className="relative flex items-end gap-4">
                <span className="font-head text-[76px] font-bold leading-[0.85] text-lime">{matchCount}</span>
                <span className="pb-1 text-[17px] font-semibold leading-snug text-white">
                  {matchCount === 1 ? "appel d'offres actif" : "appels d'offres actifs"}
                  <br />
                  <span className="font-normal text-white/70">{matchCount === 1 ? "correspond" : "correspondent"} à ton profil</span>
                </span>
              </p>
              <p className="relative mt-4 text-[15px] leading-relaxed text-white/75">{lead.replace(/^appels? d'offres actifs? correspond(?:ent)? à ce que tu cherches\.\s*/, "")}</p>
            </>
          ) : (
            <p className="relative flex items-start gap-3 text-[16px] leading-relaxed text-white/90">
              <Sparkles className="mt-1 h-5 w-5 shrink-0 text-lime" aria-hidden="true" />
              {lead}
            </p>
          )}
          {chips.length > 0 && (
            <div className="relative mt-5 flex flex-wrap gap-2">
              {chips.map((c) => (
                <Pill key={c}>{c}</Pill>
              ))}
              {extra > 0 && <Pill>{`+${extra}`}</Pill>}
            </div>
          )}
        </div>
      </Reveal>

      {/* Aperçu : de vrais appels d'offres qui correspondent */}
      {preview.length > 0 && (
        <Reveal delay={300} className="mt-8">
          <h2 className="font-head text-lg font-bold text-ink">Un aperçu de ce qui t'attend</h2>
          <ul className="mt-3 space-y-2.5">
            {preview.map((tender) => (
              <PreviewItem key={tender.id} tender={tender} />
            ))}
          </ul>
        </Reveal>
      )}

      {/* Free : comparaison Free / Pro ; Pro et Entreprise : simple accès à l'espace */}
      {plan === "free" ? (
        <Reveal delay={450} className="mt-8">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Ton forfait actuel</p>
              <p className="mt-1 font-head text-xl font-bold text-ink">Free</p>
              <ul className="mt-4 space-y-2.5 text-[14px] text-ink-soft">
                {FREE_FEATURES.map((f, i) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className={`mt-0.5 h-4 w-4 shrink-0 ${i === 2 ? "text-line" : "text-lime"}`} strokeWidth={3} aria-hidden="true" />
                    <span className={i === 2 ? "text-ink-soft/70" : ""}>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative rounded-2xl bg-darker p-5 text-white ring-2 ring-lime shadow-[0_14px_36px_rgba(124,179,66,0.22)]">
              <span className="absolute -top-3 right-4 rounded-full bg-lime px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-ink">Recommandé</span>
              <p className="text-xs font-semibold uppercase tracking-wide text-lime">Pour ne rien rater</p>
              <p className="mt-1 font-head text-xl font-bold">Pro</p>
              <ul className="mt-4 space-y-2.5 text-[14px] text-white/85">
                {PRO_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" strokeWidth={3} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="mt-5 font-head text-lg font-bold">
                79 000 GNF<span className="text-sm font-normal text-white/60"> / mois</span>
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center gap-3">
            <Button href={continueHref ?? "/abonnement?plan=pro"} className="w-full gap-2 sm:w-auto sm:min-w-72">
              <Bell className="h-4 w-4" aria-hidden="true" />
              Activer mes alertes
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <a
              href="/app"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-4 text-[15px] font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Continuer avec Free
            </a>
            <p className="text-center text-xs text-ink-soft">Tes choix sont enregistrés. Ils s'activent dès que tu passes en Pro.</p>
          </div>
        </Reveal>
      ) : (
        <Reveal delay={450} className="mt-8 text-center">
          {plan === "pro" && sectors.length > 3 && (
            <p className="mx-auto mb-4 max-w-md text-sm text-ink-soft">
              Tu as choisi {sectors.length} secteurs : ton forfait en suit 3. Les autres restent enregistrés dans ton profil.
            </p>
          )}
          <Button href="/app" className="w-full gap-2 sm:w-auto sm:min-w-72">
            Ouvrir AOMakity
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Reveal>
      )}
    </div>
  );
}
