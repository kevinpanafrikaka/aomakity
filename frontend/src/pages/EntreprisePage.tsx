import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, LoaderCircle } from "lucide-react";
import { Frame } from "../lib/embedded";
import ImageUploader from "../components/ImageUploader";
import OrganisationProfileView, { type ProfileSection } from "../components/OrganisationProfileView";
import CompanyVerificationCard from "../components/CompanyVerificationCard";
import CompanyVerifiedCard from "../components/CompanyVerifiedCard";
import AccountFields, { EMPTY_ACCOUNT, accountOf, accountProblem, type AccountForm } from "../components/AccountFields";
import OrganisationFields from "../components/OrganisationFields";
import { EMPTY_ORGANISATION, claimAomGift, fetchAomGift, fetchMyProfile, fetchOrganisation, rememberNext, saveOrganisation, savePerson, saveSearchPrefs, type CompanyVerification, type MyProfile, type OrganisationForm } from "../lib/api";
import { organisationCompletion, organisationProblem } from "../lib/organisation";

// « Mon entreprise » (05/10/2026, demande de Kevin) : page dédiée pour voir et corriger le profil Organisation
// après coup — jusqu'ici ce formulaire n'existait que dans le tunnel d'abonnement (/abonnement), caché une fois
// le profil marqué complet (profile_completed_at posé). Un compte passé à Entreprise sans vraiment remplir ce
// formulaire (ex. upgrade de test) garde alors un nom provisoire (nom Google ou préfixe d'email) affiché partout
// dans l'espace connecté, sans aucun moyen de le corriger. Adresse /app/organisation (comme Mon
// abonnement…) : s'ouvre dans la 2e colonne de l'accueil sans changer d'interface (Frame, voir lib/embedded.tsx).
// 13/10/2026 : ouvert à tous les forfaits (décision de Kevin) — RCCM, NIF, email pro et site ne sont obligatoires
// que pour le forfait Entreprise.

export default function EntreprisePage() {
  const navigate = useNavigate();
  const { hash, key } = useLocation();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [org, setOrg] = useState<OrganisationForm>(EMPTY_ORGANISATION);
  const [account, setAccount] = useState<AccountForm>(EMPTY_ACCOUNT);
  const [savedAccount, setSavedAccount] = useState<AccountForm>(EMPTY_ACCOUNT);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [section, setSection] = useState<ProfileSection | null>(null); // carte en cours de modification
  const [savedSection, setSavedSection] = useState<ProfileSection | null>(null); // « Enregistré » sur cette carte
  // Profil en lecture par défaut ; le formulaire ne s'ouvre qu'à la demande (bouton « Modifier » d'une carte).
  // Une fiche jamais remplie (pas de nom) s'ouvre directement en modification.
  const [editing, setEditing] = useState(false);
  const [savedOrg, setSavedOrg] = useState<OrganisationForm>(EMPTY_ORGANISATION);
  const [verification, setVerification] = useState<CompanyVerification | null>(null);
  // 20 AOM offerts au lancement : versés dès que l'entreprise est vérifiée (dit sur la carte « Ton entreprise est vérifiée »).
  const [giftMessage, setGiftMessage] = useState<string | null>(null);
  // Vrai seulement juste après la saisie du bon code : la carte de confirmation ne revient pas aux visites suivantes.
  const [justVerified, setJustVerified] = useState(false);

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
        setAccount(accountOf(profile));
        setSavedAccount(accountOf(profile));
        setLogo(profile.companyLogoUrl);
        setCover(profile.companyCoverUrl);
        const { form, complete, verification: v } = await fetchOrganisation();
        if (cancelled) return;
        setVerification(v);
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

  // Bandeau « Ton compte doit être vérifié » et liens « Vérifier » (#verification) : amènent la carte à l'écran, à
  // chaque clic.
  useEffect(() => {
    if (!ready || hash !== "#verification") return;
    const timer = setTimeout(() => document.getElementById("verification")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => clearTimeout(timer);
  }, [ready, hash, key]);

  // « Modifier » des Réglages des alertes (#recherche) : ouvre directement « Ce que tu cherches ».
  useEffect(() => {
    if (!ready || hash !== "#recherche") return;
    startEdit("prefs");
    const timer = setTimeout(() => document.getElementById("org-card-prefs")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, hash, key]);

  // Le crayon d'une carte ouvre ses seuls champs, sur place (30/12/2026). Une carte à la fois.
  function startEdit(next: ProfileSection) {
    setSavedSection(null);
    setError(null);
    const target = section ?? next;
    setSection(target);
    showCard(target);
  }

  function showCard(target: ProfileSection) {
    requestAnimationFrame(() => document.getElementById(`org-card-${target}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  function cancelEdit() {
    setOrg(savedOrg);
    setAccount(savedAccount);
    setError(null);
    setSection(null);
  }

  async function handleVerified(v: CompanyVerification) {
    setVerification(v);
    setJustVerified(true);
    try {
      if ((await fetchAomGift()).status !== "eligible") return;
      const gift = await claimAomGift();
      setGiftMessage(`${gift.aom} AOM offerts sont sur ton solde.`);
    } catch {
      // Le bandeau de l'accueil et de « Mon solde » refait la demande à la prochaine visite.
    }
  }

  // Cartes « Le responsable du compte » et « Ce que tu cherches » : enregistrées à part, sans toucher à l'organisation.
  async function saveAccount(e: FormEvent, target: "person" | "prefs") {
    e.preventDefault();
    const p = accountProblem(account, target);
    setError(p);
    if (p) return;
    setSaving(true);
    try {
      if (target === "person") await savePerson(account);
      else await saveSearchPrefs(savedAccount, account);
      setSavedAccount(account);
      setSavedSection(target);
      setSection(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer. Réessaie dans un instant.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSavedSection(null);
    // RCCM et NIF ne sont plus exigés pour Nimba : la vérification par le domaine suffit (27/12/2026).
    const p = organisationProblem(org, false);
    if (p) {
      setError(p);
      // Ancien compte sans type d'organisation : le champ manquant est dans « À propos », on l'ouvre.
      if (section && (!org.nature || (org.nature === "entreprise" && !org.orgType))) {
        setSection("about");
        showCard("about");
      }
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await saveOrganisation(org);
      setSavedOrg(org);
      setSavedSection(section);
      setSection(null);
      setEditing(false);
      if (!section) window.scrollTo({ top: 0, behavior: "smooth" });
      const wasVerified = verification?.verified === true;
      fetchOrganisation()
        .then((r) => {
          setVerification(r.verification);
          // Changement de site : le badge est parti, on amène la carte de vérification à l'écran.
          if (wasVerified && !r.verification.verified) {
            setJustVerified(false);
            setTimeout(() => document.getElementById("verification")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
          }
        })
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'enregistrer. Réessaie dans un instant.");
    } finally {
      setSaving(false);
    }
  }

  const verifiedDomain = verification?.verified ? verification.domain : null;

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
          <div className="mb-5">
            <h1 className="font-head text-3xl font-bold text-ink">Organisation</h1>
            <p className="mt-1 text-ink-soft">Le nom, le statut, le siège et le logo de ton organisation, affichés dans ton espace AOMakity.</p>
          </div>
        )}

        {!ready && (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}

        {ready && me && !editing && (
          <div className="space-y-5">
            <OrganisationProfileView
              org={savedOrg}
              account={savedAccount}
              searching={me.space !== "emetteur"}
              logo={logo}
              onLogoChange={setLogo}
              cover={cover}
              onCoverChange={setCover}
              verification={verification}
              completion={organisationCompletion(savedOrg, Boolean(logo))}
              onEdit={startEdit}
              editing={section}
              savedSection={savedSection}
              form={
                section && (
                  <form onSubmit={(e) => void (section === "person" || section === "prefs" ? saveAccount(e, section) : handleSave(e))} noValidate>
                    {section === "person" || section === "prefs" ? (
                      <AccountFields section={section} form={account} onChange={setAccount} />
                    ) : (
                      <OrganisationFields org={org} onChange={setOrg} forEntreprise={false} extended section={section} verifiedDomain={verifiedDomain} />
                    )}
                    {error && (
                      <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        {error}
                      </p>
                    )}
                    <FormButtons saving={saving} onCancel={cancelEdit} />
                  </form>
                )
              }
            >
              {verification && !verification.verified && (
                <CompanyVerificationCard verification={verification} onAddWebsite={() => startEdit("contact")} onVerified={handleVerified} />
              )}
              {justVerified && <CompanyVerifiedCard issuer={me.space === "emetteur"} gift={giftMessage} />}
            </OrganisationProfileView>
          </div>
        )}

        {ready && me && editing && (
          <div className="space-y-5">
            <CompletionCard {...organisationCompletion(org, Boolean(logo))} />

            <ImageUploader
              target="logo"
              label="Logo de ton entreprise"
              hint="Il représente ton compte partout dans AOMakity. Recadré au carré : choisis une image bien centrée."
              initial={<Building2 className="h-10 w-10 text-white/70" aria-hidden="true" />}
              url={logo}
              onChange={setLogo}
            />

            <form id="org-edit-form" onSubmit={handleSave} noValidate className="scroll-mt-24 rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
              <h2 className="font-head text-xl font-bold text-ink">Décris ton organisation</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Seuls le nom et le statut sont obligatoires. Le site web sert à faire vérifier ton entreprise.
              </p>
              <div className="mt-5">
                <OrganisationFields org={org} onChange={setOrg} forEntreprise={false} extended />
              </div>

              {error && (
                <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <FormButtons saving={saving} />
            </form>
          </div>
        )}
    </Frame>
  );
}

function FormButtons({ saving, onCancel }: { saving: boolean; onCancel?: () => void }) {
  return (
    <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      {onCancel && (
        <button type="button" onClick={onCancel} disabled={saving} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-line px-5 text-[15px] font-semibold text-ink-soft hover:border-ink/30 hover:text-ink">
          Annuler
        </button>
      )}
      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-6 text-[15px] font-semibold text-[#16211a] hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {saving ? "Enregistrement" : "Enregistrer"}
      </button>
    </div>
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
        <span className="text-sm font-semibold text-lime-deep">{percent} %</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Fiche complète">
        <div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
      {missing.length > 0 ? (
        <p className="mt-3 text-sm text-ink-soft">
          Il manque {shown.join(", ")}
          {rest > 0 ? ` et ${rest} autre${rest > 1 ? "s" : ""} élément${rest > 1 ? "s" : ""}` : ""}.
        </p>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">Tout est renseigné. Pense à la mettre à jour si quelque chose change.</p>
      )}
    </section>
  );
}
