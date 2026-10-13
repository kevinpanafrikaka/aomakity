import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Check, Clock, Gift, LoaderCircle, Lock, ShieldCheck } from "lucide-react";
import dirigeantImage from "../assets/entreprise/dirigeant.webp";
import equipeImage from "../assets/entreprise/equipe.webp";
import {
  checkPromoCode,
  fetchMyProfile,
  fetchOrganisation,
  fetchSubscription,
  initiatePayment,
  redeemPromoCode,
  rememberNext,
  saveOrganisation,
  type OrganisationForm,
  type PaidPlan,
  type Period,
  type PromoCheck,
  type SubscriptionInfo,
} from "../lib/api";
import { CITIES, COMPANY_SIZES, ORG_TYPES, REGIONS, SECTORS } from "../lib/profileOptions";

// Tunnel d'abonnement : choix du forfait et de la durée, profil Organisation (Entreprise seulement, obligatoire
// avant paiement), puis redirection vers la page de paiement ChapChapPay. Le client revient sur /paiement/retour.
//
// Lien promotionnel (12/10/2026, option B, demande de Kevin) : ?promo=CODE force le forfait du code et remplace
// le paiement par une activation gratuite (POST /promo/:code/redeem). Le code suit le même chemin que plan/period
// à travers l'inscription (rememberNext mémorise l'adresse complète, y compris ?promo=…, et takeNext() y ramène
// une fois le compte créé) — aucun nouveau mécanisme de mémorisation, juste le même déjà en place.

// soon = annoncé mais pas encore disponible : affiché en gris avec « Bientôt », jamais présenté comme acquis.
type Feature = { text: string; soon?: boolean };

const PLANS: Record<PaidPlan, { name: string; tagline: string; monthly: number; annual: number; features: Feature[] }> = {
  pro: {
    name: "Pro",
    tagline: "Pour ne rien rater dans tes secteurs",
    monthly: 79000,
    annual: 869000,
    features: [
      { text: "3 secteurs et 2 régions suivis" },
      { text: "Rapport quotidien par email, à l'heure de ton choix" },
      { text: "Appels d'offres nationaux inclus" },
      { text: "2 comptes : toi et un collègue", soon: true },
    ],
  },
  entreprise: {
    name: "Entreprise",
    tagline: "Pour les équipes qui répondent à beaucoup d'appels d'offres",
    monthly: 159000,
    annual: 1749000,
    features: [
      { text: "Secteurs et régions illimités" },
      { text: "Alertes email instantanées, en plus du rapport quotidien" },
      { text: "Export CSV des appels d'offres" },
      { text: "Jusqu'à 4 comptes : toi et 3 collègues", soon: true },
      { text: "Alertes WhatsApp", soon: true },
    ],
  },
};

// Volet image (ordinateur seulement, même modèle que la page de profil) : suit le forfait choisi.
const SIDE: Record<PaidPlan, { src: string; title: React.ReactNode; text: string }> = {
  pro: {
    src: dirigeantImage,
    title: (
      <>
        Ne rate plus un <span className="italic text-lime">appel d'offres</span> de tes secteurs
      </>
    ),
    text: "Chaque jour, à l'heure de ton choix, les nouveaux avis qui te concernent arrivent dans ta boîte mail.",
  },
  entreprise: {
    src: equipeImage,
    title: (
      <>
        Les opportunités <span className="italic text-lime">dès leur publication</span>
      </>
    ),
    text: "Alertes instantanées, secteurs et régions illimités : pour les équipes qui répondent à beaucoup d'appels d'offres.",
  },
};

function FeatureList({ features, dark }: { features: Feature[]; dark: boolean }) {
  return (
    <ul className={`mt-4 space-y-2 text-[14px] ${dark ? "text-white/85" : "text-ink-soft"}`}>
      {features.map((f) => (
        <li key={f.text} className={`flex items-start gap-2 ${f.soon ? (dark ? "text-white/45" : "text-ink-soft/60") : ""}`}>
          {f.soon ? (
            <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" strokeWidth={3} aria-hidden="true" />
          )}
          <span>
            {f.text}
            {f.soon && (
              <span className={`ml-1.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${dark ? "bg-white/10 text-white/60" : "bg-line text-ink-soft"}`}>
                Bientôt
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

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

const money = (n: number) => `${n.toLocaleString("fr-FR")} GNF`;
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function Field({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export default function AbonnementPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const promoCode = params.get("promo");
  const [promo, setPromo] = useState<PromoCheck | null>(null);
  const promoActive = promo?.valid === true;
  // Un code valide impose son forfait (ignore ?plan=) ; sans code, ou code invalide/déjà utilisé, le choix normal reprend.
  const plan: PaidPlan = promoActive ? promo.plan : params.get("plan") === "entreprise" ? "entreprise" : "pro";
  const period: Period = params.get("period") === "annual" ? "annual" : "monthly";
  const cancelled = params.get("annule") === "1";

  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [orgComplete, setOrgComplete] = useState(true);
  const [org, setOrg] = useState<OrganisationForm>(EMPTY_ORG);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redeemed, setRedeemed] = useState(false);

  function choose(nextPlan: PaidPlan, nextPeriod: Period) {
    setError(null);
    setParams({ plan: nextPlan, period: nextPeriod }, { replace: true });
  }

  const nextPath = `/abonnement?plan=${plan}&period=${period}${promoCode ? `&promo=${promoCode}` : ""}`;

  useEffect(() => {
    let cancelledLoad = false;
    (async () => {
      try {
        // Vérification publique du code, avant de savoir si la personne est connectée — pour afficher le bandeau
        // « offert » même à un visiteur anonyme qui vient d'ouvrir le lien, avant de l'envoyer s'inscrire.
        if (promoCode) {
          const check = await checkPromoCode(promoCode).catch((): PromoCheck => ({ valid: false, reason: "not_found" }));
          if (!cancelledLoad) setPromo(check);
        }
        const profile = await fetchMyProfile();
        if (cancelledLoad) return;
        if (!profile) {
          rememberNext(nextPath);
          navigate("/inscription", { replace: true });
          return;
        }
        if (!profile.profileCompleted) {
          rememberNext(nextPath);
          navigate("/profil", { replace: true });
          return;
        }
        const [sub, organisation] = await Promise.all([fetchSubscription().catch(() => null), fetchOrganisation().catch(() => null)]);
        if (cancelledLoad) return;
        setSubscription(sub);
        setOrgComplete(organisation?.complete ?? false);
        setReady(true);
      } catch {
        if (!cancelledLoad) {
          setError("Impossible de charger la page. Vérifie ta connexion et réessaie.");
          setReady(true);
        }
      }
    })();
    return () => {
      cancelledLoad = true;
    };
    // plan et period ne servent qu'à mémoriser le retour ; on ne recharge pas quand l'utilisateur les change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  function orgProblem(): string | null {
    if (!org.name.trim()) return "Indique le nom de ton organisation.";
    if (!org.orgType) return "Choisis le type d'organisation.";
    if (!org.sector) return "Choisis le secteur principal.";
    if (!org.cityRegion || !org.city) return "Choisis la région, puis la ville du siège.";
    if (!org.companySize) return "Indique le nombre d'employés.";
    if (!org.billingName.trim()) return "Indique le nom de la personne à facturer.";
    return null;
  }

  async function handlePay(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (plan === "entreprise" && !orgComplete) {
      const problem = orgProblem();
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    try {
      if (plan === "entreprise" && !orgComplete) {
        await saveOrganisation(org);
        setOrgComplete(true);
      }
      const { transactionId, paymentUrl } = await initiatePayment(plan, period);
      try {
        sessionStorage.setItem("makony:transaction", transactionId);
      } catch {
        // l'adresse de retour contient déjà l'identifiant
      }
      window.location.assign(paymentUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de lancer le paiement. Réessaie dans un instant.");
      setBusy(false);
    }
  }

  // Lien promotionnel : même garde Organisation que le paiement, mais l'activation remplace ChapChapPay.
  async function handleRedeem(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (plan === "entreprise" && !orgComplete) {
      const problem = orgProblem();
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    try {
      if (plan === "entreprise" && !orgComplete) {
        await saveOrganisation(org);
        setOrgComplete(true);
      }
      await redeemPromoCode(promoCode as string);
      setRedeemed(true);
      setTimeout(() => navigate("/app", { replace: true }), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'activer ce code. Réessaie dans un instant.");
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
      </div>
    );
  }

  const chosen = PLANS[plan];
  const amount = period === "annual" ? chosen.annual : chosen.monthly;
  const saving = chosen.monthly * 12 - chosen.annual;
  const active = subscription?.status === "active" ? subscription : null;
  const cities = org.cityRegion ? (CITIES[org.cityRegion] ?? []) : [];

  const side = SIDE[plan];

  return (
    <div className="flex min-h-screen bg-[#fafbf8]">
      {/* Volet image (ordinateur) : même modèle que la page de profil, l'image suit le forfait choisi. */}
      <aside className="relative hidden w-5/12 max-w-xl shrink-0 overflow-hidden lg:sticky lg:top-0 lg:block lg:h-screen">
        {(Object.keys(SIDE) as PaidPlan[]).map((key) => (
          <img
            key={key}
            src={SIDE[key].src}
            alt=""
            fetchPriority={key === plan ? "high" : undefined}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${key === plan ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-darker via-darker/70 to-darker/10" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <a href="/" className="font-head text-2xl font-bold text-white drop-shadow">
            AOMakity<span className="text-lime">.</span>
          </a>
          <div key={plan} className="animate-step-in">
            <h2 className="font-head text-3xl font-bold leading-tight text-white">{side.title}</h2>
            <p className="mt-3 max-w-sm text-[17px] leading-relaxed text-white/80">{side.text}</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink lg:invisible">
            AOMakity<span className="text-lime">.</span>
          </a>
          <a href="/app" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Retour
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-8 sm:pt-12">
        <h1 className="font-head text-3xl font-bold text-ink">Choisis ton forfait</h1>
        <p className="mt-1.5 text-ink-soft">Mensuel ou annuel. Pas de prélèvement automatique : tu paies chaque période toi-même, et tu peux arrêter quand tu veux.</p>

        {cancelled && (
          <p role="status" className="mt-5 rounded-md border border-line bg-white px-4 py-3 text-sm text-ink-soft">
            Le paiement a été annulé : rien n'a été débité. Tu peux réessayer quand tu veux.
          </p>
        )}
        {active && (
          <p role="status" className="mt-5 rounded-md border border-lime/40 bg-lime/10 px-4 py-3 text-sm text-ink">
            Ton forfait <strong>{PLANS[active.plan].name}</strong> est actif jusqu'au {dateFr(active.current_period_end)}.
            {active.plan === plan ? " Si tu paies maintenant, la nouvelle période s'ajoute à celle en cours." : " Un changement de forfait démarre à la date du paiement."}
          </p>
        )}
        {promoActive && (
          <p role="status" className="mt-5 flex items-start gap-2 rounded-md border border-lime/40 bg-lime/10 px-4 py-3 text-sm text-ink">
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-lime-deep" aria-hidden="true" />
            Lien promotionnel : forfait <strong>{PLANS[promo.plan].name}</strong> offert{" "}
            {promo.endsAt ? `jusqu'au ${dateFr(promo.endsAt)}` : `pour ${promo.durationDays} jours`}, sans paiement.
          </p>
        )}
        {promo?.valid === false && (
          <p role="alert" className="mt-5 rounded-md border border-line bg-white px-4 py-3 text-sm text-ink-soft">
            {promo.reason === "already_used"
              ? "Ce lien promotionnel a déjà été utilisé."
              : promo.reason === "expired"
                ? "Ce lien promotionnel a expiré."
                : "Ce lien promotionnel n'existe pas ou n'est plus valide."} Tu peux quand même choisir un forfait ci-dessous.
          </p>
        )}

        {/* Durée et choix du forfait : masqués quand un code promo valide impose déjà le forfait et sa durée. */}
        {!promoActive && (
          <>
            <div role="radiogroup" aria-label="Durée" className="mt-8 inline-flex rounded-lg bg-line p-1">
              {(
                [
                  ["monthly", "Mensuel"],
                  ["annual", "Annuel"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={period === value}
                  onClick={() => choose(plan, value)}
                  className={`min-h-11 cursor-pointer rounded-md px-5 text-sm font-semibold transition-colors ${
                    period === value ? "bg-white text-ink shadow-sm" : "text-ink-soft hover:text-ink"
                  }`}
                >
                  {label}
                  {value === "annual" && <span className="ml-2 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-ink">1 mois offert</span>}
                </button>
              ))}
            </div>

            {/* Forfait actuel : on voit ce qu'on a déjà avant de voir ce qu'on gagne. */}
            {!active && (
              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-dashed border-line bg-white px-4 py-3 text-sm">
                <span className="font-semibold text-ink">Free</span>
                <span className="rounded-full bg-line px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ink-soft">Ton forfait actuel</span>
                <span className="text-ink-soft">Recherche et résumés IA illimités, sans alertes ni rapport quotidien.</span>
              </div>
            )}

            <div role="radiogroup" aria-label="Forfait" className="mt-5 grid gap-4 sm:grid-cols-2">
              {(Object.keys(PLANS) as PaidPlan[]).map((key) => {
                const p = PLANS[key];
                const on = plan === key;
                const price = period === "annual" ? p.annual : p.monthly;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => choose(key, period)}
                    className={`flex cursor-pointer flex-col rounded-2xl border p-5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/30 ${
                      on ? "border-lime bg-darker text-white shadow-[0_14px_36px_rgba(22,33,26,0.22)] ring-2 ring-lime" : "border-line bg-white text-ink hover:border-lime/60"
                    }`}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-head text-xl font-bold">{p.name}</span>
                        {active?.plan === key && (
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${on ? "bg-white/15 text-white/80" : "bg-line text-ink-soft"}`}>
                            Ton forfait actuel
                          </span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-lime bg-lime" : "border-line"}`}
                      >
                        {on && <Check className="h-4 w-4 text-ink" strokeWidth={3} />}
                      </span>
                    </span>
                    <span className={`mt-1 block text-sm sm:min-h-10 ${on ? "text-white/70" : "text-ink-soft"}`}>{p.tagline}</span>
                    <span className="mt-4 block font-head text-2xl font-bold">
                      {money(price)}
                      <span className={`text-sm font-normal ${on ? "text-white/60" : "text-ink-soft"}`}>{period === "annual" ? " / an" : " / mois"}</span>
                    </span>
                    {period === "annual" && (
                      <span className={`mt-1 block text-xs font-semibold ${on ? "text-lime" : "text-lime-deep"}`}>
                        soit {money(Math.round(p.annual / 12))} / mois · 1 mois offert
                      </span>
                    )}
                    <FeatureList features={p.features} dark={on} />
                  </button>
                );
              })}
            </div>
          </>
        )}
        {promoActive && (
          <div className="mt-5 rounded-2xl border border-lime bg-darker p-5 text-white sm:p-7">
            <span className="font-head text-xl font-bold">{PLANS[promo.plan].name}</span>
            <span className="mt-1 block text-sm text-white/70">{PLANS[promo.plan].tagline}</span>
            <FeatureList features={PLANS[promo.plan].features} dark />
          </div>
        )}

        <form onSubmit={promoActive ? handleRedeem : handlePay} noValidate className="mt-8">
          {/* Profil Organisation : obligatoire avant de payer Entreprise */}
          {plan === "entreprise" && !orgComplete && (
            <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7">
              <h2 className="font-head text-xl font-bold text-ink">Décris ton organisation</h2>
              <p className="mt-1 text-sm text-ink-soft">Le forfait Entreprise est lié à ton organisation. L'immatriculation est facultative.</p>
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
            </section>
          )}

          {/* Récapitulatif et paiement — ou activation gratuite si un code promo valide impose son forfait. */}
          <section className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-7">
            <h2 className="font-head text-xl font-bold text-ink">Récapitulatif</h2>
            <dl className="mt-4 space-y-2 text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Forfait</dt>
                <dd className="font-semibold text-ink">{chosen.name}{promoActive ? "" : ` · ${period === "annual" ? "annuel" : "mensuel"}`}</dd>
              </div>
              {!promoActive && period === "annual" && (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-soft">Économie sur l'année</dt>
                  <dd className="font-semibold text-lime">{money(saving)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-t border-line pt-3 text-lg">
                <dt className="font-semibold text-ink">{promoActive ? (promo.endsAt ? `Offert jusqu'au ${dateFr(promo.endsAt)}` : `Offert pour ${promo.durationDays} jours`) : "Total à payer"}</dt>
                <dd className="font-head text-xl font-bold text-ink">{promoActive ? "0 GNF" : money(amount)}</dd>
              </div>
            </dl>

            {error && (
              <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            {redeemed && (
              <p role="status" className="mt-4 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">
                Accès activé ! Redirection vers ton espace…
              </p>
            )}

            <button
              type="submit"
              disabled={busy || redeemed}
              className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-7 py-3.5 text-[15px] font-semibold text-ink transition-transform duration-150 hover:bg-[#9ccc65] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
            >
              {busy ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {promoActive ? "Activation en cours" : "Redirection vers le paiement"}
                </>
              ) : promoActive ? (
                <>
                  <Gift className="h-4 w-4" aria-hidden="true" />
                  Activer mon accès gratuit
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Payer {money(amount)}
                </>
              )}
            </button>
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-soft">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden="true" />
              {promoActive
                ? "Aucune carte ni paiement requis : ce lien active directement ton accès."
                : "Tu seras redirigé vers la page de paiement sécurisée de notre partenaire ChapChapPay. AOMakity ne voit ni ne conserve tes informations de paiement."}
            </p>
          </section>
        </form>
      </main>
      </div>
    </div>
  );
}
