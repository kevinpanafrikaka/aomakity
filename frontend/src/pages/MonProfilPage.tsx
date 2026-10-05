import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, LoaderCircle } from "lucide-react";
import { Frame } from "../lib/embedded";
import ImageUploader from "../components/ImageUploader";
import { Choice, Chips, Fieldset, INPUT_CLASS, toggle } from "./ProfilPage";
import { fetchMyProfile, rememberNext, submitProfile, type MyProfile, type ProfileForm } from "../lib/api";
import { CITIES, EXPERIENCES, JOB_ROLES, MARKET_SIZES, MARKET_TYPES, REFERRAL_SOURCES, REGIONS, SECTORS, USAGE_MODES } from "../lib/profileOptions";

// « Mon profil » éditable (05/10/2026, demande de Kevin) : la page /profil (ProfilPage.tsx) reste l'écran
// d'inscription en 3 étapes avec son volet plein écran, pas adapté à la 2e colonne de l'accueil. Une fois le
// profil complet, le menu du compte doit mener ici (/app/profil) : même formulaire mais à plat, dans la colonne,
// avec sa propre photo de profil (l'ancienne page « Mes photos » est retirée, son champ avatar vient ici).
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

export default function MonProfilPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileForm>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        if (!profile) {
          rememberNext("/app/profil");
          navigate("/inscription", { replace: true });
          return;
        }
        if (!profile.profileCompleted) {
          rememberNext("/app/profil");
          navigate("/profil", { replace: true });
          return;
        }
        setMe(profile);
        setAvatar(profile.avatarUrl);
        setForm({
          firstName: profile.fullFirstName ?? "",
          lastName: profile.lastName ?? "",
          jobRole: profile.jobRole,
          usageMode: profile.usageMode,
          sectors: profile.sectors,
          regions: profile.regions,
          allRegions: profile.regions.length >= REGIONS.length,
          marketTypes: profile.marketTypes,
          marketSize: profile.marketSize,
          experience: profile.experience,
          cityRegion: profile.cityRegion,
          city: profile.city,
          freeDescription: profile.freeDescription,
          whatsappNumber: profile.whatsappNumber,
          referralSource: profile.referralSource,
        });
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

  function problem(): string | null {
    if (!form.firstName.trim() || !form.lastName.trim()) return "Ton prénom et ton nom sont nécessaires.";
    if (!form.jobRole) return "Choisis ta fonction.";
    if (!form.usageMode) return "Dis-nous pourquoi tu utilises AOMakity.";
    if (form.sectors.length === 0) return "Choisis au moins un secteur.";
    if (!form.allRegions && form.regions.length === 0) return "Choisis au moins une région ou « Toute la Guinée ».";
    if (form.marketTypes.length === 0) return "Choisis au moins un type de marché.";
    if (!form.marketSize) return "Choisis la taille de marché qui te convient.";
    if (!form.experience) return "Indique ton expérience des marchés publics.";
    if (!form.cityRegion || !form.city) return "Choisis ta région, puis ta ville.";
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
      await submitProfile({ ...form, regions: form.allRegions ? REGIONS : form.regions });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer. Réessaie dans un instant.");
    } finally {
      setSaving(false);
    }
  }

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
      <h1 className="font-head text-3xl font-bold text-ink">Mon profil</h1>
      <p className="text-ink-soft">Ta photo, ton identité et ce que tu cherches sur AOMakity.</p>

      {!ready && (
        <div className="flex justify-center py-20">
          <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
        </div>
      )}

      {ready && me && (
        <>
          <ImageUploader
            target="avatar"
            label="Photo de profil"
            hint="Une photo de toi. Elle apparaît dans ton espace AOMakity. JPEG, PNG ou WebP."
            initial={(me.firstName ?? "?").slice(0, 1).toUpperCase()}
            url={avatar}
            onChange={setAvatar}
          />

          <form onSubmit={handleSave} noValidate className="space-y-6 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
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

            <Fieldset legend="Quelle taille de marché te convient ?">
              <Choice options={MARKET_SIZES} value={form.marketSize} onChange={(v) => update("marketSize", v)} />
            </Fieldset>

            <Fieldset legend="Ton expérience des marchés publics ?">
              <Choice options={EXPERIENCES} value={form.experience} onChange={(v) => update("experience", v)} />
            </Fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cityRegion" className="text-sm font-semibold text-ink">Ta région</label>
                <select id="cityRegion" value={form.cityRegion} onChange={(e) => setForm((f) => ({ ...f, cityRegion: e.target.value, city: "" }))} className={`${INPUT_CLASS} mt-1.5`}>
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

            {error && (
              <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            {saved && !error && (
              <p role="status" className="flex items-center gap-2 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                <Check className="h-4 w-4 text-lime" aria-hidden="true" /> Enregistré.
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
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
