import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, Check, Compass, FilePlus2, Search, ShieldCheck, LoaderCircle, Sparkles, Target, type LucideIcon } from "lucide-react";
import { CardIcon, typeIcon } from "../components/icons/CardIcon";
import step2Image from "../assets/profil/step2.webp";
import step3Image from "../assets/profil/step3.webp";
import dirigeantImage from "../assets/entreprise/dirigeant.webp";
import OrganisationBasicsFields from "../components/OrganisationBasicsFields";
import Button from "../components/Button";
import { Amount } from "../components/aom/Aom";
import {
  EMPTY_BASICS,
  fetchMatchCount,
  saveOrganisationBasics,
  fetchTenders,
  fetchTenderCount,
  fetchMyProfile,
  logoutUser,
  submitProfile,
  takeNext,
  type MyProfile,
  type OrganisationBasics,
  type Plan,
  type TenderCard,
  type ProfileForm,
} from "../lib/api";
import {
  JOB_ROLES,
  REFERRAL_SOURCES,
  REGIONS,
  type Option,
} from "../lib/profileOptions";
import { basicsProblem } from "../lib/organisation";
import { PLAN_AOM } from "../lib/planNames";
import { GNF_PER_AOM, gnf } from "../lib/aom";
import { siteHref } from "../lib/urls";
import ProfilePrefsFields from "../components/ProfilePrefsFields";
import { forgetSpace, readSpace, rememberSpace, type Space } from "../lib/space";
import Dropdown from "../components/app/Dropdown";

// Formulaire d'inscription en deux écrans (26/12/2026, décision de Kevin : « un compte = une entreprise ») :
// 1. « Ton entreprise et toi » : nature, forme OHADA (entreprise), nom, siège, puis prénom, nom, fonction ;
// 2. « Ce que tu cherches » : secteurs, régions, types de marché, origine (facultative) ;
// puis annonce de fin selon le forfait (docs/annonces-onboarding.md). Usage, description et WhatsApp ne sont plus
// demandés ici (WhatsApp : « Mon profil » ; Chariow demande le numéro au paiement). RCCM, NIF, effectif… : « Mon
// entreprise ». Compte créé avant cette date sans organisation décrite : l'écran 1 seul, réduit à l'organisation. Toutes les valeurs sont revalidées côté serveur (workers/user/src/onboarding.ts).

export const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";
const SUBMIT_CLASS =
  "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

// Photo du volet gauche (desktop) et du bandeau (mobile) par étape ; l'écran de fin reprend la vue de nuit.
// `focus` = point d'intérêt (visages) pour le recadrage du bandeau mobile, qui n'affiche qu'une bande.
// 0 = « Que veux-tu faire ? » ; 6 = fin du parcours émetteur (organisation enregistrée, vérification à venir).
type Step = 0 | 1 | 2 | 5 | 6;
const STEP_IMAGES: Record<Step, { src: string; focus: string }> = {
  0: { src: step3Image, focus: "50% 40%" },
  1: { src: dirigeantImage, focus: "50% 22%" },
  6: { src: dirigeantImage, focus: "50% 22%" },
  2: { src: step2Image, focus: "50% 32%" },
  5: { src: step3Image, focus: "50% 40%" },
};

// Pictogramme à côté du titre du formulaire, par étape.
const STEP_ICONS: Record<0 | 1 | 2 | 6, LucideIcon> = { 0: Compass, 1: Building2, 2: Target, 6: ShieldCheck };

// Texte posé sur la photo (ordinateur), réécrit le 27/12/2026 à la demande de Kevin : une idée par écran, qui ne répète
// pas le formulaire d'à côté. Plus de pictogramme en double ni de rangée de chiffres identique partout : le nombre
// d'appels d'offres en cours n'apparaît que là où il sert (écran 2), lu en direct.
function panelText(step: Step, issuer: boolean, openTenders: number | null): { title: string; text: string } {
  if (step === 0) return { title: "Un marché à gagner, ou un marché à confier ?", text: "AOMakity réunit ceux qui cherchent des marchés et ceux qui en proposent." };
  if (step === 1 && issuer) return { title: "Montre aux entreprises qui lance le marché.", text: "Le nom de ton organisation accompagnera chaque appel d'offres que tu publies." };
  if (step === 1) return { title: "Présente-toi comme devant un client.", text: "Quelques informations suffisent pour créer ta fiche. Tu la compléteras quand tu voudras." };
  if (step === 2)
    return {
      title: openTenders && openTenders > 1 ? `${openTenders} appels d'offres en cours. Trouvons les tiens.` : "Trouvons les appels d'offres faits pour toi.",
      text: "Tes choix nous servent à repérer les appels d'offres qui te concernent.",
    };
  if (step === 6) return { title: "Une organisation vérifiée inspire confiance.", text: "Les entreprises savent à qui elles répondent." };
  return { title: "Ton prochain marché est peut-être déjà là.", text: "Les appels d'offres de Guinée, réunis au même endroit." };
}

const EMPTY: ProfileForm = {
  firstName: "",
  lastName: "",
  jobRole: "",
  usageMode: "",
  sectors: [],
  regions: [],
  allRegions: false,
  marketTypes: [],
  freeDescription: "",
  whatsappNumber: "",
  referralSource: "",
};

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
            {option.hint ? (
              <span className="block">
                {option.label}
                <span className="mt-0.5 block text-xs font-normal text-ink-soft">{option.hint}</span>
              </span>
            ) : (
              option.label
            )}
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
function StepBadge({ n }: { n: 0 | 1 | 2 | 6 }) {
  const Icon = STEP_ICONS[n];
  return (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime/15 ring-1 ring-lime/30">
      <Icon className="h-5 w-5 text-lime" aria-hidden="true" />
    </span>
  );
}

export default function ProfilPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>(1);
  // Espace choisi (écran 0) ou indiqué par le bouton du site (?espace=…).
  const [space, setSpace] = useState<Space | null>(() => readSpace());
  // Vrai quand l'écran 0 a été montré : l'écran 1 propose alors de revenir changer de choix.
  const [askedSpace, setAskedSpace] = useState(false);
  const [basics, setBasics] = useState<OrganisationBasics>(EMPTY_BASICS);
  // Compte créé avant le 26/12/2026 : profil déjà rempli, seule l'organisation manque (une seule fois).
  const [companyOnly, setCompanyOnly] = useState(false);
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
    // Aperçu : les premiers AO qui correspondent (vrais résultats, jamais inventés). Échec silencieux.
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
        if (profile.profileCompleted && !profile.companyReady) {
          setCompanyOnly(true);
        } else if (profile.profileCompleted && profile.space === "emetteur") {
          setSpace("emetteur");
          setStep(6);
        } else if (profile.profileCompleted) {
          setStep(5);
          void loadCount(profile.sectors, profile.regions, profile.marketTypes);
        } else if (!readSpace()) {
          setStep(0);
          setAskedSpace(true);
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

  function validate(current: number): string | null {
    if (current === 1) {
      const org = basicsProblem(basics);
      if (org) return org;
      if (companyOnly) return null;
      if (!form.firstName.trim() || !form.lastName.trim()) return "Ton prénom et ton nom sont nécessaires pour continuer.";
      if (!form.jobRole) return "Choisis ta fonction.";
    }
    if (current === 2) {
      if (form.sectors.length === 0) return "Choisis au moins un secteur.";
      if (!form.allRegions && form.regions.length === 0) return "Choisis au moins une région ou « Toute la Guinée ».";
      if (form.marketTypes.length === 0) return "Choisis au moins un type de marché.";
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
    if (companyOnly) {
      setSaving(true);
      try {
        await saveOrganisationBasics(basics);
        navigate(takeNext() ?? "/app", { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Impossible d'enregistrer ton organisation. Réessaie dans un instant.");
      } finally {
        setSaving(false);
      }
      return;
    }
    if (step === 1 && space === "emetteur") {
      // Émetteur : pas de « Ce que tu cherches ». L'organisation et la personne sont enregistrées ; la vérification
      // de l'organisation (code envoyé à l'email pro) est l'écran suivant de l'Espace émetteur.
      setSaving(true);
      try {
        await submitProfile(form, basics, "emetteur");
        forgetSpace();
        takeNext();
        setStep(6);
        window.scrollTo({ top: 0 });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Impossible d'enregistrer pour le moment. Vérifie ta connexion et réessaie.");
      } finally {
        setSaving(false);
      }
      return;
    }
    if (step === 1) {
      setStep(2);
      window.scrollTo({ top: 0 });
      return;
    }
    setSaving(true);
    try {
      await submitProfile(form, basics, "soumissionnaire");
      forgetSpace();
      // Récupère ET efface la destination mémorisée (le bouton de l'annonce de fin s'en sert).
      const next = takeNext();
      if (next) setContinueHref(next);
      const regions = form.allRegions ? REGIONS : form.regions;
      await loadCount(form.sectors, regions, form.marketTypes);
      const refreshed = await fetchMyProfile();
      setMe(refreshed ?? me);
      setStep(5);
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

  const issuer = space === "emetteur";
  const panel = panelText(step, issuer, totalTenders);
  // Barre d'étapes : deux étapes nommées, différentes selon l'espace (l'écran 0 n'en fait pas partie).
  const stepLabels = issuer ? (["Ton organisation", "Vérification"] as const) : (["Ton organisation", "Ce que tu cherches"] as const);
  const showSteps = (step === 1 || step === 2) && !companyOnly;

  // Compte créé mais formulaire pas fini : sans cette sortie, on ne pouvait plus se connecter avec un autre compte
  // (l'app ramenait toujours ici).
  async function handleSwitchAccount() {
    await logoutUser().catch(() => undefined);
    navigate("/inscription", { replace: true });
  }

  function chooseSpace(next: Space) {
    rememberSpace(next);
    setSpace(next);
    setError(null);
    setStep(1);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="flex min-h-screen bg-white">
      {/* Volet gauche (desktop) : identité + message de l'étape */}
      <aside className="relative hidden w-5/12 max-w-xl shrink-0 overflow-hidden lg:sticky lg:top-0 lg:block lg:h-screen">
        {([0, 1, 2, 5] as const).map((n) => (
          <img
            key={n}
            src={STEP_IMAGES[n].src}
            alt=""
            fetchPriority={n === 1 ? "high" : undefined}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${(step === 6 ? 1 : step) === n ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-darker via-darker/70 to-darker/10" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <img src="/brand/logo-blanc.png" alt="AOMakity" width={150} height={30} className="h-8 w-auto self-start drop-shadow" />
          <div key={step} className="animate-step-in max-w-md">
            <h2 className="text-balance font-head text-[2.1rem] font-bold leading-[1.15] text-white">{panel.title}</h2>
            <p className="mt-4 text-pretty text-[17px] leading-relaxed text-white/85">{panel.text}</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-[#fafbf8]">
        {/* Téléphone : barre sombre avec le logo (comme la page de connexion), plus de photo qui prend la place. */}
        <div className="flex h-14 items-center justify-between bg-darker px-5 lg:hidden">
          <img src="/brand/logo-blanc.png" alt="AOMakity" width={130} height={26} className="h-6 w-auto" />
          {showSteps && <span className="text-xs font-semibold uppercase tracking-wide text-white/70">Étape {step} sur 2</span>}
        </div>

        {/* Fin du parcours émetteur : la carte est seule, elle est centrée dans la hauteur de l'écran. */}
        <main className={`mx-auto w-full max-w-xl flex-1 px-5 sm:px-6 ${step === 6 ? "flex flex-col justify-center py-10" : "pb-10 pt-5 sm:pb-16 sm:pt-10"}`}>
          <div className={step === 2 || (step === 1 && askedSpace && !companyOnly) ? "min-h-11" : ""}>
            {(step === 2 || (step === 1 && askedSpace && !companyOnly)) && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(step === 2 ? 1 : 0);
                }}
                className="-ml-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Retour
              </button>
            )}
          </div>

          {showSteps && (
            // Deux étapes nommées : on sait d'emblée ce qui reste à faire.
            <ol className="mt-1 grid grid-cols-2 gap-3" aria-label={`Étape ${step} sur 2`}>
              {stepLabels.map((label, i) => {
                const n = i + 1;
                const done = n < step;
                const current = n === step;
                return (
                  <li key={label} aria-current={current ? "step" : undefined}>
                    <span className={`block h-1.5 rounded-full transition-colors duration-300 ${n <= step ? "bg-lime" : "bg-line"}`} />
                    <span className={`mt-2 flex items-center gap-1.5 text-[13px] font-semibold ${current ? "text-ink" : "text-ink-soft"}`}>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                          done ? "bg-lime text-ink" : current ? "bg-ink text-white" : "bg-line text-ink-soft"
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" aria-hidden="true" /> : n}
                      </span>
                      {label}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className={step === 1 || step === 2 ? "mt-5 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-8" : "mt-2"}>
            <div key={step} className="animate-step-in">
        {step === 0 && <SpaceChoice initial={space} onChoose={chooseSpace} />}

        {step === 6 && <IssuerDone />}

        {step === 1 && (
          <form onSubmit={handleNext} className="space-y-6" noValidate>
            <div>
              <div className="flex items-center gap-3">
                <StepBadge n={1} />
                <h1 className="font-head text-[26px] font-bold leading-tight text-ink sm:text-[28px]">
                  {companyOnly ? "Décris ton organisation" : issuer ? "Ton organisation et toi" : "Ton entreprise et toi"}
                </h1>
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                {companyOnly
                  ? "AOMakity s'adresse aux organisations : dis-nous qui tu représentes. Une minute, une seule fois."
                  : issuer
                    ? "Une minute. Ton email professionnel servira à l'étape suivante, la vérification."
                    : "Une minute. RCCM, NIF et le reste pourront attendre « Mon entreprise »."}
              </p>
            </div>
            <OrganisationBasicsFields
              value={basics}
              onChange={(next) => {
                setError(null);
                setBasics(next);
              }}
              personName={`${form.firstName || me?.fullFirstName || ""} ${form.lastName || me?.lastName || ""}`}
            />
            {!companyOnly && (
              <div className="space-y-4 border-t border-line pt-5">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Toi</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="firstName" className="text-sm font-semibold text-ink">Ton prénom</label>
                    <input id="firstName" autoComplete="given-name" maxLength={60} value={form.firstName} onChange={(e) => update("firstName", e.target.value)} className={`${INPUT_CLASS} mt-1.5`} />
                  </div>
                  <div>
                    <label htmlFor="lastName" className="text-sm font-semibold text-ink">Ton nom</label>
                    <input id="lastName" autoComplete="family-name" maxLength={60} value={form.lastName} onChange={(e) => update("lastName", e.target.value)} className={`${INPUT_CLASS} mt-1.5`} />
                  </div>
                </div>
                <Fieldset legend="Ta fonction">
                  <Dropdown variant="form" label="Ta fonction" placeholder="Choisir ma fonction" value={form.jobRole} options={JOB_ROLES} onChange={(v) => update("jobRole", v)} />
                </Fieldset>
              </div>
            )}
            <CertifyBox
              checked={basics.certified}
              independant={basics.nature === "independant"}
              onChange={(certified) => {
                setError(null);
                setBasics({ ...basics, certified });
              }}
            />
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
                    {companyOnly ? "Enregistrer" : "Continuer"}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleNext} className="space-y-7" noValidate>
            <div>
              <div className="flex items-center gap-3">
                <StepBadge n={2} />
                <h1 className="font-head text-[26px] font-bold leading-tight text-ink sm:text-[28px]">Ce que tu cherches</h1>
              </div>
              <p className="mt-2 text-sm text-ink-soft">
                Tes choix servent à te proposer les bons appels d'offres. Avec Nakry, tes alertes portent sur les appels d'offres de Conakry ; avec Nimba, sur toute la Guinée.
              </p>
            </div>
            <ProfilePrefsFields
              sectors={form.sectors}
              regions={form.regions}
              allRegions={form.allRegions}
              marketTypes={form.marketTypes}
              onSectors={(v) => update("sectors", v)}
              onRegions={(all, v) => setForm((f) => ({ ...f, allRegions: all, regions: v }))}
              onMarketTypes={(v) => update("marketTypes", v)}
            />
            <Fieldset legend="Comment as-tu connu AOMakity ? (facultatif)">
              <Dropdown variant="form" label="Comment as-tu connu AOMakity ?" placeholder="Choisir" value={form.referralSource} options={REFERRAL_SOURCES} onChange={(v) => update("referralSource", v)} />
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
                    Terminer
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </button>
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
          {me && step <= 2 && (
            <p className="mt-6 text-center text-sm text-ink-soft">
              {me.email ? <>Connecté avec <strong className="break-all text-ink">{me.email}</strong> ·</> : "Ce n'est pas le bon compte ?"}{" "}
              <button
                type="button"
                onClick={() => void handleSwitchAccount()}
                className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-ink underline underline-offset-2 hover:text-lime-deep"
              >
                Changer de compte
              </button>
            </p>
          )}
        </main>
      </div>
    </div>
  );
}

// Annonce de fin de formulaire — textes de docs/annonces-onboarding.md §1. Vert forêt (#16211A) et vert lime
// (#7CB342), les deux couleurs de AOMakity. Les blocs apparaissent l'un après l'autre.
// Les deux forfaits payants ne diffèrent que par la zone des alertes : la carte ne dit que ça, le reste est commun (COMMON).
const OFFERS = [
  { plan: "entreprise", name: "Nimba", zone: "Toute la Guinée", text: "Tu es prévenu pour chaque région du pays." },
  { plan: "pro", name: "Nakry", zone: "Conakry", text: "Tu es prévenu pour les appels d'offres de la capitale." },
] as const;
const COMMON = ["Alertes instantanées et rapport quotidien", "Les appels d'offres de ton profil en premier", "Candidature en ligne aux appels d'offres d'AOMakity", "Export CSV"];

function Reveal({ delay, className = "", children }: { delay: number; className?: string; children: ReactNode }) {
  return (
    <div className={`animate-rise ${className}`} style={{ ["--d" as string]: `${delay}ms` }}>
      {children}
    </div>
  );
}

// Adresse d'un forfait : celle mémorisée avant l'inscription (elle peut porter un code promo) si elle vise ce forfait ou n'en vise aucun.
function offerHref(plan: "pro" | "entreprise", saved: string | null): string {
  if (saved?.startsWith("/abonnement")) {
    const wanted = new URLSearchParams(saved.split("?")[1] ?? "").get("plan");
    if (!wanted || wanted === plan) return saved;
  }
  return `/abonnement?plan=${plan}`;
}

function Pill({ children }: { children: string }) {
  return <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15">{children}</span>;
}

function PreviewItem({ tender }: { tender: TenderCard }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-white p-4">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-lime/15">
        <CardIcon name="emetteur" className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{tender.title}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
          {tender.region && (
            <span className="inline-flex items-center gap-1">
              <CardIcon name="region" />
              {tender.region}
            </span>
          )}
          {tender.procurement_type && (
            <span className="inline-flex items-center gap-1">
              <CardIcon name={typeIcon(tender.procurement_type)} />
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
    lead = "Alertes instantanées, rapport quotidien et export CSV sont actifs pour les appels d'offres situés à Conakry, dans tous tes secteurs.";
  } else if (plan === "entreprise") {
    lead = "Alertes instantanées, rapport quotidien et export CSV sont actifs pour tous tes secteurs et toutes tes régions.";
  } else if (matchCount === null) {
    lead = "Avec le forfait Gratuit, tu peux chercher dans tous les appels d'offres collectés et lire leur résumé. Avec un forfait, on te prévient par email, sans que tu aies à chercher.";
  } else if (matchCount === 0) {
    lead = "Aucun appel d'offres actif ne correspond encore à ton profil, mais nous en collectons chaque jour. Avec un forfait, on te prévient dès qu'il en arrive un.";
  } else {
    lead = "Avec un forfait, ils passent en premier dans ton fil et on te prévient dès qu'un nouveau arrive.";
  }

  return (
    <div>
      <Reveal delay={0} className="text-center">
        <span className="animate-pop relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-darker shadow-[0_8px_28px_rgba(22,33,26,0.25)]">
          <span className="absolute inset-0 rounded-full ring-2 ring-lime/70" aria-hidden="true" />
          <Check className="h-9 w-9 text-lime" strokeWidth={3} aria-hidden="true" />
        </span>
        <h1 className="mt-6 font-head text-[30px] font-bold leading-tight text-ink">{title}</h1>
        <p className="mt-1.5 text-ink-soft">Voici ce qu'AOMakity a déjà trouvé pour toi.</p>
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
              <p className="relative mt-4 text-[15px] leading-relaxed text-white/75">{lead}</p>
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
            {preview.slice(0, 2).map((tender) => (
              <PreviewItem key={tender.id} tender={tender} />
            ))}
          </ul>
        </Reveal>
      )}

      {/* Gratuit : les deux forfaits payants, Nimba recommandé (01/01/2027, décision de Kevin) ; payant : accès à l'espace */}
      {plan === "free" ? (
        <Reveal delay={450} className="mt-9">
          <h2 className="font-head text-[22px] font-bold leading-tight text-ink">Où veux-tu être alerté ?</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {OFFERS.map((offer) => {
              const best = offer.plan === "entreprise";
              return (
                <div
                  key={offer.plan}
                  className={`relative flex flex-col rounded-2xl p-5 ${best ? "bg-darker text-white ring-2 ring-lime shadow-[0_14px_36px_rgba(124,179,66,0.22)]" : "border border-line bg-white text-ink"}`}
                >
                  {best && <span className="absolute -top-3 right-4 rounded-full bg-lime px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-ink">Recommandé</span>}
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={`text-[15px] font-semibold ${best ? "text-lime" : "text-[#4F7A22]"}`}>{offer.name}</p>
                    <p className="flex items-center font-head text-lg font-bold">
                      <Amount value={PLAN_AOM[offer.plan].monthly} coin={24} />
                      <span className={`ml-1.5 text-sm font-normal ${best ? "text-white/70" : "text-ink-soft"}`}>/ mois</span>
                    </p>
                  </div>
                  <p className={`text-right text-sm ${best ? "text-white/70" : "text-ink-soft"}`}>= {gnf(PLAN_AOM[offer.plan].monthly * GNF_PER_AOM)} GNF</p>
                  <p className="mt-2 font-head text-2xl font-bold leading-tight">{offer.zone}</p>
                  <p className={`mt-1.5 flex-1 text-[15px] leading-relaxed ${best ? "text-white/75" : "text-ink-soft"}`}>{offer.text}</p>
                  <a
                    href={offerHref(offer.plan, continueHref)}
                    className={`mt-5 inline-flex min-h-12 items-center justify-center rounded-md px-4 text-[15px] font-semibold transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/40 ${
                      best ? "bg-lime text-ink hover:bg-[#9ccc65]" : "border border-line bg-white text-ink hover:border-lime"
                    }`}
                  >
                    Choisir {offer.name}
                  </a>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-2xl border border-line bg-white p-5">
            <p className="text-[15px] font-semibold text-ink">Dans les deux forfaits</p>
            <ul className="mt-3 grid gap-2.5 text-[15px] text-ink-soft">
              {COMMON.map((f) => (
                <li key={f} className="flex items-start gap-2.5">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-lime" strokeWidth={3} aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 text-center">
            <a href={continueHref && !continueHref.startsWith("/abonnement") ? continueHref : "/app"} className="inline-flex min-h-11 items-center rounded-md px-4 text-[15px] font-semibold text-ink underline underline-offset-4 hover:text-[#4F7A22]">
              Continuer avec le forfait Gratuit
            </a>
            <p className="mt-1 text-sm text-ink-soft">Recherche et résumés IA, sans alertes.</p>
          </div>
        </Reveal>
      ) : (
        <Reveal delay={450} className="mt-8 text-center">
          <Button href="/app" className="w-full gap-2 sm:w-auto sm:min-w-72">
            Ouvrir AOMakity
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Reveal>
      )}
    </div>
  );
}

// Attestation de la personne qui inscrit l'organisation (26/12/2026, décision de Kevin). Un indépendant se représente
// lui-même : on ne lui fait certifier que l'exactitude des informations. La date est gardée côté serveur.
function CertifyBox({ checked, independant, onChange }: { checked: boolean; independant: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 text-sm leading-relaxed transition-colors ${
        checked ? "border-lime bg-lime/10 text-ink" : "border-line bg-white text-ink-soft hover:border-lime/60"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#4F7A22]"
      />
      <span>
        {independant
          ? "Je certifie que les informations fournies sont exactes"
          : "Je certifie être autorisé(e) à représenter cette organisation et que les informations fournies sont exactes"}
        , conformément aux{" "}
        <a href={siteHref("/conditions")} target="_blank" rel="noreferrer" className="font-semibold text-[#4F7A22] underline underline-offset-2">
          Conditions d'utilisation
        </a>
        .
      </span>
    </label>
  );
}

// Écran 0 « Que veux-tu faire ? » (26/12/2026, décision de Kevin) : deux grandes cartes. Sauté quand le bouton du site
// a déjà indiqué l'espace (?espace=…).
function SpaceChoice({ initial, onChoose }: { initial: Space | null; onChoose: (space: Space) => void }) {
  const [picked, setPicked] = useState<Space | null>(initial);
  const cards: { space: Space; icon: LucideIcon; tag: string; title: string; text: string; points: string[] }[] = [
    {
      space: "soumissionnaire",
      icon: Search,
      tag: "Soumissionnaire",
      title: "Trouver et répondre aux appels d'offres",
      text: "Pour les entreprises, indépendants et ONG qui cherchent des marchés.",
      points: ["Tous les appels d'offres de Guinée au même endroit", "Résumés clairs et alertes sur tes secteurs"],
    },
    {
      space: "emetteur",
      icon: FilePlus2,
      tag: "Émetteur",
      title: "Publier mes appels d'offres",
      text: "Pour les organisations qui achètent\u00a0: entreprises, ONG, projets, institutions.",
      points: ["Ton appel d'offres vu par les entreprises de ton secteur", "Candidatures reçues en ligne, au même endroit"],
    },
  ];
  return (
    <div>
      <div className="flex items-center gap-3">
        <StepBadge n={0} />
        <h1 className="font-head text-[26px] font-bold leading-tight text-ink sm:text-[28px]">Que veux-tu faire sur AOMakity ?</h1>
      </div>
      <p className="mt-2 text-sm text-ink-soft">Choisis ce qui te correspond. Tu pourras ajouter l'autre usage plus tard.</p>
      <div role="radiogroup" aria-label="Que veux-tu faire sur AOMakity ?" className="mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map((card) => {
          const dark = card.space === "emetteur";
          const on = picked === card.space;
          return (
            <button
              key={card.space}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(card.space)}
              className={`group flex cursor-pointer flex-col overflow-hidden rounded-2xl text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/40 active:translate-y-0 ${
                on ? "ring-[3px] ring-lime ring-offset-2" : ""
              } ${
                dark
                  ? "bg-[#16211A] text-white shadow-[0_10px_30px_rgba(22,33,26,0.25)] hover:shadow-[0_14px_36px_rgba(22,33,26,0.35)]"
                  : "border border-line bg-white text-ink shadow-[0_2px_24px_rgba(22,33,26,0.06)] hover:border-lime hover:shadow-[0_10px_30px_rgba(22,33,26,0.10)]"
              }`}
            >
              <span className="flex flex-1 flex-col p-5 sm:p-6">
                <span className="flex items-center gap-3">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${dark ? "bg-lime text-[#16211A]" : "bg-lime/15 text-[#4F7A22] ring-1 ring-lime/30"}`}>
                    <card.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className={`flex-1 text-xs font-semibold ${dark ? "text-lime" : "text-[#4F7A22]"}`}>{card.tag}</span>
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      on ? "border-lime bg-lime text-[#16211A]" : dark ? "border-white/40" : "border-line"
                    }`}
                  >
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                </span>
                <span className="mt-4 font-head text-xl font-bold leading-snug">{card.title}</span>
                <span className={`mt-1.5 text-sm ${dark ? "text-white/70" : "text-ink-soft"}`}>{card.text}</span>
                <span className="mt-4 grid gap-2">
                  {card.points.map((point) => (
                    <span key={point} className={`flex items-start gap-2 text-[13px] ${dark ? "text-white/90" : "text-ink"}`}>
                      <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${dark ? "text-lime" : "text-[#4F7A22]"}`} aria-hidden="true" />
                      {point}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" disabled={!picked} onClick={() => picked && onChoose(picked)} className={`mt-6 ${SUBMIT_CLASS}`}>
        Continuer
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

// Fin du parcours émetteur (étape 1 de l'Espace émetteur) : l'organisation est enregistrée ; la vérification (site web +
// adresse email du même domaine, code à 6 chiffres) se fait dans « Mon entreprise » (27/12/2026, décision de Kevin).
function IssuerDone() {
  return (
    <div className="rounded-2xl border border-line bg-white p-6 text-center shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-8">
      <div className="flex items-center justify-center gap-2.5 sm:gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime/15 ring-1 ring-lime/30 sm:h-10 sm:w-10">
          <Check className="h-5 w-5 text-[#4F7A22]" aria-hidden="true" />
        </span>
        <h1 className="font-head text-xl font-bold leading-tight text-ink sm:text-[28px]">Organisation enregistrée</h1>
      </div>
      <p className="mt-4 text-balance text-[15px] leading-relaxed text-ink-soft">
        Pour publier, vérifie-la avec ton site web et une adresse email du même domaine.
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <a
          href="/app/organisation#verification"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-colors hover:bg-[#9ccc65] sm:w-auto"
        >
          Vérifier mon entreprise
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
        {/* La vérification n'est exigée que pour publier : on peut entrer dans l'application et la faire plus tard, depuis
            l'Espace émetteur (27/12/2026 : il arrivait sur le fil des soumissionnaires). */}
        <a
          href="/app/emetteur"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-md border border-line bg-white px-6 py-3.5 text-[15px] font-semibold text-ink transition-colors hover:border-lime hover:bg-surface sm:w-auto"
        >
          Plus tard
        </a>
      </div>
    </div>
  );
}
