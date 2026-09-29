import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, CircleCheck, LoaderCircle } from "lucide-react";
import Button from "../components/Button";
import {
  fetchMatchCount,
  fetchMyProfile,
  submitProfile,
  type MyProfile,
  type Plan,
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

// Formulaire de profil en trois écrans, puis annonce de fin selon le forfait (docs/formulaire-profil.md et
// docs/annonces-onboarding.md). Toutes les valeurs sont revalidées côté serveur (workers/user/src/onboarding.ts).

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";
const SUBMIT_CLASS =
  "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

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

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function Fieldset({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-ink">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-ink-soft">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </fieldset>
  );
}

function Chips({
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
            className={`min-h-11 cursor-pointer rounded-md border px-3.5 py-2 text-left text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              on ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime/60 hover:text-ink"
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function Choice({ options, value, onChange }: { options: Option[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid gap-2">
      {options.map((option) => {
        const on = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={`min-h-11 cursor-pointer rounded-md border px-4 py-2.5 text-left text-sm font-semibold transition-colors ${
              on ? "border-lime bg-lime/15 text-ink" : "border-line bg-white text-ink-soft hover:border-lime/60 hover:text-ink"
            }`}
          >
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

function plural(n: number, one: string, many: string): string {
  return n > 1 ? many : one;
}

export default function ProfilPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [form, setForm] = useState<ProfileForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);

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
  }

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
        if (profile.profileCompleted) {
          setStep(4);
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
      if (!form.usageMode) return "Dis-nous pourquoi tu utilises Makony.";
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
      if (!form.referralSource) return "Dis-nous comment tu as connu Makony.";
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
      const regions = form.allRegions ? REGIONS : form.regions;
      await loadCount(form.sectors, regions, form.marketTypes);
      const refreshed = await fetchMyProfile();
      setMe(refreshed ?? me);
      setStep(4);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer pour le moment. Vérifie ta connexion et réessaie.");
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

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col px-6 pb-16 pt-8">
      <div className="flex items-center justify-between">
        <span className="font-head text-xl font-bold text-ink">
          Makony<span className="text-lime">.</span>
        </span>
        {step > 1 && step < 4 && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setStep((step - 1) as 1 | 2);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Retour
          </button>
        )}
      </div>

      {step < 4 && (
        <div className="mt-8" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label={`Étape ${step} sur 3`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Étape {step} sur 3</p>
          <div className="mt-2 flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-lime" : "bg-line"}`} />
            ))}
          </div>
        </div>
      )}

      <div key={step} className="animate-step-in mt-8">
        {step === 1 && (
          <form onSubmit={handleNext} className="space-y-6" noValidate>
            <div>
              <h1 className="font-head text-2xl font-bold text-ink">Qui es-tu ?</h1>
              <p className="mt-1.5 text-sm text-ink-soft">Quelques informations pour personnaliser Makony.</p>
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
            <Fieldset legend="Tu utilises Makony pour…">
              <Choice options={USAGE_MODES} value={form.usageMode} onChange={(v) => update("usageMode", v)} />
            </Fieldset>
            <ErrorMessage message={error} />
            <button type="submit" className={SUBMIT_CLASS}>Continuer</button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleNext} className="space-y-7" noValidate>
            <div>
              <h1 className="font-head text-2xl font-bold text-ink">Que cherches-tu ?</h1>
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
            <ErrorMessage message={error} />
            <button type="submit" className={SUBMIT_CLASS}>Continuer</button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={handleNext} className="space-y-6" noValidate>
            <div>
              <h1 className="font-head text-2xl font-bold text-ink">Pour affiner</h1>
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
            <Fieldset legend="Comment as-tu connu Makony ?">
              <Choice options={REFERRAL_SOURCES} value={form.referralSource} onChange={(v) => update("referralSource", v)} />
            </Fieldset>
            <ErrorMessage message={error} />
            <button type="submit" disabled={saving} className={SUBMIT_CLASS}>
              {saving ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Enregistrement
                </>
              ) : (
                "Terminer"
              )}
            </button>
          </form>
        )}

        {step === 4 && <ProfileDone plan={me?.plan ?? "free"} firstName={me?.firstName ?? null} matchCount={matchCount} sectors={me?.sectors ?? form.sectors} regions={me?.regions ?? []} />}
      </div>

      {step === 4 && error && <div className="mt-6"><ErrorMessage message={error} /></div>}
    </main>
  );
}

// Annonces de fin de formulaire — textes de docs/annonces-onboarding.md §1.
function ProfileDone({
  plan,
  firstName,
  matchCount,
  sectors,
  regions,
}: {
  plan: Plan;
  firstName: string | null;
  matchCount: number | null;
  sectors: string[];
  regions: string[];
}) {
  const title = `Ton profil est prêt${firstName ? `, ${firstName}` : ""}`;
  const list = (items: string[]) => items.join(", ");

  let body: ReactNode;
  if (plan === "free") {
    if (matchCount === null) {
      body = "Avec Free, tu peux chercher dans tous les appels d'offres collectés et lire leur résumé. Avec Pro, on te prévient chaque jour par email, sans que tu aies à chercher.";
    } else if (matchCount === 0) {
      body = "Aucun appel d'offres actif ne correspond encore à ton profil, mais nous en collectons chaque jour. Avec Pro, on te prévient dès qu'il en arrive un.";
    } else if (matchCount === 1) {
      body = "1 appel d'offres actif correspond à ce que tu cherches. Avec Free, tu le retrouves en cherchant dans Makony. Avec Pro, on te prévient dès qu'un nouveau arrive.";
    } else {
      body = `${matchCount} appels d'offres actifs correspondent à ce que tu cherches. Avec Free, tu les retrouves en cherchant dans Makony. Avec Pro, on te prévient chaque jour par email, sans que tu aies à chercher.`;
    }
  } else if (plan === "pro") {
    body = `Tes alertes portent sur ${list(sectors.slice(0, 3))} et ${list(regions.slice(0, 2))}. Les appels d'offres nationaux sont toujours inclus. Ton premier rapport arrive demain.`;
  } else {
    body = "Alertes instantanées, rapport quotidien, export CSV et WhatsApp sont actifs pour tous tes secteurs et toutes tes régions.";
  }

  return (
    <div className="text-center">
      <CircleCheck className="mx-auto h-12 w-12 text-lime" aria-hidden="true" />
      <h1 className="mt-5 font-head text-2xl font-bold text-ink">{title}</h1>
      <p className="mx-auto mt-3 max-w-md text-ink-soft">{body}</p>
      {plan === "pro" && sectors.length > 3 && (
        <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft">
          Tu as choisi {sectors.length} {plural(sectors.length, "secteur", "secteurs")} : ton forfait en suit 3. Les autres restent enregistrés dans ton profil.
        </p>
      )}
      <div className="mt-8 flex flex-col items-center gap-3">
        {plan === "free" ? (
          <>
            <Button href="/#tarifs" className="w-full sm:w-auto">Activer mes alertes (Pro, 79 000 GNF/mois)</Button>
            <a href="/" className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
              Continuer avec Free
            </a>
            <p className="text-xs text-ink-soft">Tes choix sont enregistrés. Ils s'activent dès que tu passes en Pro.</p>
          </>
        ) : (
          <Button href="/" className="w-full sm:w-auto">Ouvrir Makony</Button>
        )}
      </div>
    </div>
  );
}
