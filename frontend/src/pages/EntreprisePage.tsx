import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Check, Clock, LoaderCircle, ShieldCheck } from "lucide-react";
import { Frame } from "../lib/embedded";
import ImageUploader from "../components/ImageUploader";
import OrganisationProfileView, { type ProfileSection } from "../components/OrganisationProfileView";
import FirmBadge from "../components/FirmBadge";
import OrganisationFields from "../components/OrganisationFields";
import { EMPTY_ORGANISATION, activateLaunchTrial, fetchLaunchTrial, fetchMyPage, fetchMyProfile, fetchOrganisation, rememberNext, saveOrganisation, type MyPageState, type MyProfile, type OrganisationForm } from "../lib/api";
import { organisationCompletion, organisationProblem } from "../lib/organisation";

// « Mon entreprise » (05/10/2026, demande de Kevin) : page dédiée pour voir et corriger le profil Organisation
// après coup — jusqu'ici ce formulaire n'existait que dans le tunnel d'abonnement (/abonnement), caché une fois
// le profil marqué complet (profile_completed_at posé). Un compte passé à Entreprise sans vraiment remplir ce
// formulaire (ex. upgrade de test) garde alors un nom provisoire (nom Google ou préfixe d'email) affiché partout
// dans l'espace connecté, sans aucun moyen de le corriger. Adresse /app/organisation (comme Mes messages, Mon
// abonnement…) : s'ouvre dans la 2e colonne de l'accueil sans changer d'interface (Frame, voir lib/embedded.tsx).
// 13/10/2026 : ouvert à tous les forfaits (décision de Kevin) — RCCM, NIF, email pro et site ne sont obligatoires
// que pour le forfait Entreprise.

// Où en est la vérification de la Page : rien demandé, document en cours d'examen, refusé (avec le motif), ou vérifiée.
function PageStatusCard({ state }: { state: MyPageState | null }) {
  if (!state) return null;
  const { page, claim } = state;
  const button = "mt-4 inline-flex min-h-11 items-center justify-center rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65]";
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
      {page ? (
        <>
          <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <FirmBadge firm={page} className="h-6 w-6" /> Ta Page est vérifiée
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            <strong>{page.name}</strong> porte le badge vert : tout le monde voit que ton entreprise a prouvé son identité.
          </p>
          <a href={`/entreprises/${page.slug}`} className={button}>Voir ma Page</a>
        </>
      ) : claim?.status === "pending_review" ? (
        <>
          <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <Clock className="h-5 w-5 text-lime-deep" aria-hidden="true" /> Vérification en cours
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Ton document pour <strong>{claim.company_name}</strong> est en cours d'examen par l'équipe AOMakity.
          </p>
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
            <ShieldCheck className="h-5 w-5 text-lime-deep" aria-hidden="true" /> Page vérifiée
          </p>
          {claim?.status === "rejected" && (
            <p role="status" className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Ta dernière demande pour <strong>{claim.company_name}</strong> a été refusée{claim.note ? ` : ${claim.note}` : "."}
            </p>
          )}
          <p className="mt-1 text-sm text-ink-soft">
            Fais vérifier ton entreprise pour gérer sa Page et afficher le badge vert. Si elle est inscrite sur Telemo, un code envoyé à son email suffit ; sinon, tu envoies ton document RCCM.
          </p>
          <a href="/app/organisation/verifier" className={button}>
            {claim?.status === "rejected" ? "Refaire une demande" : "Faire vérifier mon entreprise"}
          </a>
        </>
      )}
    </section>
  );
}

export default function EntreprisePage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [org, setOrg] = useState<OrganisationForm>(EMPTY_ORGANISATION);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Profil en lecture par défaut ; le formulaire ne s'ouvre qu'à la demande (bouton « Modifier » d'une carte).
  // Une fiche jamais remplie (pas de nom) s'ouvre directement en modification.
  const [editing, setEditing] = useState(false);
  const [savedOrg, setSavedOrg] = useState<OrganisationForm>(EMPTY_ORGANISATION);
  const [pageState, setPageState] = useState<MyPageState | null>(null);
  // Offre de lancement : tant que le profil Organisation empêche le mois Entreprise offert, on demande les champs du
  // forfait Entreprise (RCCM, NIF, email pro, site, personne à facturer) ; l'essai démarre à l'enregistrement.
  const [trialOffer, setTrialOffer] = useState(false);
  const [trialStarted, setTrialStarted] = useState<string | null>(null);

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
        setCover(profile.companyCoverUrl);
        fetchMyPage().then((state) => !cancelled && setPageState(state)).catch(() => undefined);
        fetchLaunchTrial()
          .then((t) => !cancelled && setTrialOffer(t.status === "needs_organisation" || t.status === "eligible"))
          .catch(() => undefined);
        const { form, complete } = await fetchOrganisation();
        if (cancelled) return;
        // Jamais enregistré : le nom en base est le nom provisoire de l'inscription (nom Google, début de l'email).
        const initial = complete ? form : { ...form, name: "" };
        setOrg(initial);
        setSavedOrg(initial);
        setEditing(!initial.name);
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

  function startEdit(section: ProfileSection) {
    setSaved(false);
    setError(null);
    setEditing(true);
    // Ouvre le formulaire, puis amène la partie demandée à l'écran.
    requestAnimationFrame(() => {
      const target = section === "ids" ? "org-section-ids" : section === "contact" ? "org-section-ids" : "org-edit-form";
      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function cancelEdit() {
    setOrg(savedOrg);
    setError(null);
    setEditing(false);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const strict = me?.plan === "entreprise" || trialOffer;
    const p = organisationProblem(org, strict);
    if (p) {
      setError(p);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveOrganisation(org, { forEntreprise: strict });
      setSaved(true);
      setSavedOrg(org);
      setEditing(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (trialOffer) {
        try {
          const trial = await activateLaunchTrial();
          if (trial.status === "active" && trial.trialEndsAt) {
            setTrialStarted(trial.trialEndsAt);
            setTrialOffer(false);
            setMe((m) => (m ? { ...m, plan: "entreprise" } : m));
          }
        } catch {
          // Organisation déjà utilisée (même RCCM ou NIF) ou offre fermée : le profil est enregistré quand même.
        }
      }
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
            <a href="/app" aria-label="AOMakity, retour à mon espace">
              <img src="/brand/logo-sombre.png" alt="AOMakity" className="h-7 w-auto" />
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
        {(!ready || editing) && (
          <>
            <h1 className="font-head text-3xl font-bold text-ink">{savedOrg.name ? "Modifier mon entreprise" : "Mon entreprise"}</h1>
            <p className="text-ink-soft">Le nom, le statut, le siège et le logo de ton organisation, affichés dans ton espace AOMakity.</p>
          </>
        )}

        {!ready && (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}

        {ready && me && !editing && (
          <>
            {saved && (
              <p role="status" className="flex items-center gap-2 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                <Check className="h-4 w-4 text-lime" aria-hidden="true" /> Profil enregistré.
              </p>
            )}
            {trialStarted && (
              <p role="status" className="rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                Ton mois du forfait Nimba offert a commencé. Il dure jusqu'au{" "}
                {new Date(trialStarted).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })}.
              </p>
            )}
            <OrganisationProfileView
              org={savedOrg}
              logo={logo}
              onLogoChange={setLogo}
              cover={cover}
              onCoverChange={setCover}
              pageState={pageState}
              completion={organisationCompletion(savedOrg, Boolean(logo))}
              onEdit={startEdit}
            />
          </>
        )}

        {ready && me && editing && (
          <>
            <CompletionCard {...organisationCompletion(org, Boolean(logo))} />

            <ImageUploader
              target="logo"
              label="Logo de ton entreprise"
              hint="Il apparaît à la place de ta photo dans ton espace AOMakity. Recadré au carré : choisis une image bien centrée."
              initial={<Building2 className="h-10 w-10 text-white/70" aria-hidden="true" />}
              url={logo}
              onChange={setLogo}
            />

            <PageStatusCard state={pageState} />

            <form id="org-edit-form" onSubmit={handleSave} noValidate className="scroll-mt-24 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
              <h2 className="font-head text-xl font-bold text-ink">Décris ton organisation</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {trialOffer
                  ? "Offre de lancement : remplis tous les champs, RCCM et NIF compris, et ton mois du forfait Nimba démarre dès l'enregistrement."
                  : me.plan === "entreprise"
                  ? "Forfait Nimba : RCCM, NIF, email professionnel et site web sont obligatoires."
                  : "Seuls le nom et le statut sont obligatoires. Les identifiants officiels serviront plus tard à faire vérifier ta Page."}
              </p>
              <div className="mt-5">
                <OrganisationFields org={org} onChange={setOrg} forEntreprise={me.plan === "entreprise" || trialOffer} extended />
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
              {trialStarted && (
                <p role="status" className="mt-3 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                  Ton mois du forfait Nimba offert a commencé. Il dure jusqu'au{" "}
                  {new Date(trialStarted).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })}.
                </p>
              )}

              <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row">
              {savedOrg.name && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-md border border-line px-6 text-[15px] font-semibold text-ink-soft hover:border-ink/30 hover:text-ink sm:w-40"
                >
                  Annuler
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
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
              </div>
            </form>
          </>
        )}
    </Frame>
  );
}

// « Fiche complète à X % » (26/12/2026) : ce qui manque est listé (3 éléments au plus) pour guider sans tout imposer.
function CompletionCard({ percent, missing }: { percent: number; missing: string[] }) {
  const shown = missing.slice(0, 3);
  const rest = missing.length - shown.length;
  return (
    <section aria-label="Progression de la fiche" className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-head text-lg font-bold text-ink">{percent === 100 ? "Ta fiche est complète" : `Fiche complète à ${percent} %`}</p>
        <span className="text-sm font-semibold text-[#4F7A22]">{percent} %</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Fiche complète">
        <div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
      {missing.length > 0 ? (
        <p className="mt-3 text-sm text-ink-soft">
          Il manque {shown.join(", ")}
          {rest > 0 ? ` et ${rest} autre${rest > 1 ? "s" : ""} élément${rest > 1 ? "s" : ""}` : ""}. Une fiche complète inspire confiance aux émetteurs et prépare le forfait Nimba.
        </p>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">Tout est renseigné. Pense à la mettre à jour si quelque chose change.</p>
      )}
    </section>
  );
}
