import RotatingWord from "../components/landing/RotatingWord";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarCheck, Check, Info, Lock, Minus, MessageCircle, RefreshCw, ShieldCheck, X } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import Footer from "../components/Footer";
import PricingSection from "./PublishPricingAom";
import { Coin, PackGrid, aom } from "./aom";
import { useSignedIn } from "../hooks/useSignedIn";
import { appHref } from "../lib/urls";
import bidderPhoto from "../assets/profil/step1.webp";
import issuerPhoto from "../assets/entreprise/dirigeant.webp";
import orangeMoneyLogo from "../assets/paiement/orange-money.webp";
import momoLogo from "../assets/paiement/momo.webp";
import visaLogo from "../assets/paiement/visa.webp";

// Page « Tarifs » (26/12/2026, maquette validée pas à pas par Kevin). Un seul écran, deux publics choisis dans
// l'en-tête et gardés dans l'adresse (?pour=emetteurs) :
// - soumissionnaires (par défaut) : les forfaits Gratuit / Nakry / Nimba, comparés par rubriques alignées
//   (Lire, Être alerté, Répondre) ;
// - émetteurs : le simulateur de crédits de la page « Publier un AO » (components/landing/PublishPricing.tsx).
// Prix : workers/payment/src/plans.ts (Nakry 55 000/mois ou 605 000/an, Nimba 110 000/mois ou 550 000/6 mois).
// Seule différence entre Nakry et Nimba : la zone des alertes (Conakry / toute la Guinée), décision du 26/12/2026.

type Audience = "soumissionnaires" | "emetteurs";
type Period = "monthly" | "annual";
type PlanKey = "free" | "pro" | "entreprise";

// Offre de lancement : Nimba offert un mois aux organisations inscrites jusqu'au 7 février 2027 inclus (heure de
// Conakry = UTC). Après, les boutons reprennent « Passer à Nimba » et le ruban disparaît, sans redéploiement.
const LAUNCH_END = Date.UTC(2027, 1, 8);

const WRAP = "mx-auto max-w-[1600px] px-5 sm:px-6 lg:px-10 2xl:px-14";

const gnf = (value: number) => value.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
const about = (value: number) => gnf(Math.round(value / 100) * 100);

interface Row {
  text: ReactNode;
  off?: boolean; // ce que le forfait n'a pas (en gris, avec un tiret)
  strong?: boolean; // la ligne qui fait la différence
}

interface Plan {
  key: PlanKey;
  name: string;
  who: string;
  monthly: number;
  long: number; // prix de la durée longue
  longMonths: number;
  longUnit: string;
  info?: ReactNode;
  read: Row[];
  alerts: Row[];
  apply: Row[];
}

const PLANS: Plan[] = [
  {
    key: "free",
    name: "Gratuit",
    who: "Pour lire et chercher",
    monthly: 0,
    long: 0,
    longMonths: 0,
    longUnit: "",
    read: [{ text: "Tous les appels d'offres" }, { text: "Résumés IA et recherche" }, { text: "Pas d'export", off: true }],
    alerts: [{ text: "Aucune alerte", off: true }, { text: "Ni rapport ni rappel", off: true }],
    apply: [{ text: "Pas de candidature en ligne", off: true }],
  },
  {
    key: "pro",
    name: "Nakry",
    who: "Pour viser Conakry",
    monthly: 55_000,
    long: 605_000,
    longMonths: 12,
    longUnit: "an",
    info: (
      <>
        <strong className="text-lime-2">Nakry, c'est Conakry.</strong> Vous recevez une alerte dès qu'un appel d'offres{" "}
        <strong>situé à Conakry</strong> correspond à vos secteurs, plus un rapport chaque jour à l'heure choisie. Vous pouvez
        postuler en ligne et exporter vos listes en CSV.
        <span className="mt-2 block italic text-white/70">Pour les entreprises et consultants qui travaillent dans la capitale.</span>
      </>
    ),
    read: [{ text: "Tous les appels d'offres" }, { text: "Résumés IA et recherche" }, { text: "Export CSV" }],
    alerts: [
      { text: <>AO de <b>Conakry</b>, tous secteurs</>, strong: true },
      { text: "Alertes instantanées + rapport quotidien" },
    ],
    apply: [{ text: "Postuler en ligne aux AO d'AOMakity", strong: true }],
  },
  {
    key: "entreprise",
    name: "Nimba",
    who: "Pour viser toute la Guinée",
    monthly: 110_000,
    long: 550_000,
    longMonths: 6,
    longUnit: "6 mois",
    info: (
      <>
        <strong className="text-lime-2">Nimba, comme le mont Nimba, le point le plus haut de Guinée.</strong> Vous recevez une
        alerte dès qu'un appel d'offres correspond à vos secteurs, <strong>partout en Guinée</strong> : Conakry, les régions, les
        marchés nationaux et les avis sans lieu précis. Plus un rapport chaque jour, la candidature en ligne et l'export CSV.
        <span className="mt-2 block italic text-white/70">Pour les entreprises qui répondent dans tout le pays.</span>
      </>
    ),
    read: [{ text: "Tous les appels d'offres" }, { text: "Résumés IA et recherche" }, { text: "Export CSV" }],
    alerts: [
      { text: <>AO de <b>toute la Guinée</b></>, strong: true },
      { text: "Alertes instantanées + rapport quotidien" },
    ],
    apply: [{ text: "Postuler en ligne aux AO d'AOMakity", strong: true }],
  },
];

const TILES = [
  { icon: CalendarCheck, title: "Réabonnement au choix", text: "Automatique depuis votre solde, ou non. Vous décidez." },
  { icon: ShieldCheck, title: "Paiement sécurisé", text: "Aucun prélèvement sur votre Mobile Money. Reçu par email." },
  { icon: RefreshCw, title: "Changer de forfait", text: "À tout moment, depuis votre compte." },
  { icon: MessageCircle, title: "Une question ?", text: "Écrivez-nous depuis votre compte." },
];

// En-tête : texte et photo propres à chaque public.
const HERO: Record<Audience, { title: ReactNode; lead: string; photo: string; cards: Array<{ title: string; text: string }> }> = {
  soumissionnaires: {
    title: (
      <>
        Lisez gratuitement.{" "}
        <span className="sm:block">
          Payez pour <RotatingWord reserve className="italic text-lime-2" words={["ne rien rater.", "être alerté le premier.", "postuler en ligne."]} />
        </span>
      </>
    ),
    lead: "Tous les appels d'offres restent en lecture libre. Un forfait vous prévient dès qu'un avis vous concerne et vous permet de déposer votre offre sur AOMakity.",
    photo: bidderPhoto,
    cards: [
      { title: "Nouvel appel d'offres", text: "Conakry · Fournitures · clôture dans 12 j" },
      { title: "Offre déposée", text: "Accusé de réception reçu" },
    ],
  },
  emetteurs: {
    title: (
      <>
        Publiez vos appels d'offres.{" "}
        <span className="sm:block">
          Payez <RotatingWord reserve className="italic text-lime-2" words={["à la durée.", "sans abonnement.", "pour le temps utile."]} />
        </span>
      </>
    ),
    lead: "Publiez votre appel d'offres, recevez les candidatures en ligne, payez seulement la durée de publication.",
    photo: issuerPhoto,
    cards: [
      { title: "Appel d'offres publié", text: "30 jours en ligne · 50 AOM" },
      { title: "12 candidatures reçues", text: "Dépôt fermé à la date limite" },
    ],
  },
};

function InfoBubble({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="inline-flex">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Ce que comprend ${name}`}
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface hover:text-ink"
      >
        <Info className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={`Ce que comprend ${name}`}
          className="absolute inset-x-4 top-[4.5rem] z-20 rounded-2xl bg-darker p-4 pr-10 text-left text-[14.5px] leading-relaxed text-white shadow-2xl sm:inset-x-5"
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fermer"
            className="absolute right-1 top-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white/60 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          {children}
        </div>
      )}
    </div>
  );
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink-soft/80">{title}</p>
      <ul className="mt-2 space-y-2 text-[15px]">
        {rows.map((row, i) => (
          <li key={i} className={`flex items-start gap-2.5 ${row.off ? "text-ink-soft/70" : "text-ink"} ${row.strong ? "font-bold" : ""}`}>
            {row.off ? (
              <Minus className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft/50" aria-hidden="true" />
            ) : (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-lime" strokeWidth={3} aria-hidden="true" />
            )}
            <span>
              {row.off && <span className="sr-only">Non inclus : </span>}
              {row.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanCard({ plan, period, launch, signedIn }: { plan: Plan; period: Period; launch: boolean; signedIn: boolean }) {
  const best = plan.key === "entreprise";
  const long = period === "annual" && plan.key !== "free";
  const amount = (long ? plan.long : plan.monthly) / 10_000;
  const unit = plan.key === "free" ? "" : long ? `/ ${plan.longUnit}` : "/ mois";
  const meta =
    plan.key === "free"
      ? "Sans limite de durée"
      : long
        ? `= ${gnf(plan.long)} GNF · 1 mois offert`
        : `= ${gnf(plan.monthly)} GNF · ≈ ${about(plan.monthly / 30)} GNF / jour`;

  // Boutons (décisions de Kevin du 26/12/2026) : « Essayer gratuitement » pour Gratuit, et pour Nimba pendant le
  // mois offert ; sinon « Passer à … ». L'application gère la connexion et revient sur la bonne page.
  let label: string;
  let href: string;
  if (plan.key === "free") {
    label = "Essayer gratuitement";
    href = appHref(signedIn ? "/app" : "/inscription?espace=soumissionnaire");
  } else if (launch) {
    label = "Essayer avec mes 20 AOM";
    href = appHref(signedIn ? "/app/solde" : "/inscription?espace=soumissionnaire");
  } else {
    label = `Passer à ${plan.name}`;
    href = appHref(`/abonnement?plan=${plan.key}&period=${long ? "annual" : "monthly"}`);
  }

  return (
    <article
      aria-labelledby={`plan-${plan.key}`}
      className={`relative flex flex-col rounded-[1.25rem] bg-white p-5 sm:p-6 ${
        best ? "border-2 border-lime shadow-[0_18px_44px_rgba(22,33,26,0.14)]" : "border border-line shadow-[0_10px_30px_rgba(22,33,26,0.06)]"
      }`}
    >

      <div className="text-center">
        <div className="flex items-center justify-center gap-1">
          <h2 id={`plan-${plan.key}`} className="font-head text-[26px] font-bold text-ink">
            {plan.name}
          </h2>
          {plan.info && <InfoBubble name={plan.name}>{plan.info}</InfoBubble>}
        </div>
        <p className="text-sm text-ink-soft">{plan.who}</p>
        <div className={`mt-4 flex min-h-[76px] items-center justify-center gap-2 rounded-2xl px-3 py-3.5 ${best ? "bg-lime/15" : "bg-surface"}`}>
          <span className="font-head text-[38px] font-bold leading-none text-ink">{aom(amount)}</span>
          {plan.key !== "free" && <Coin size={48} />}
          <span className="text-left text-xs font-semibold leading-tight text-ink-soft">
            {plan.key === "free" ? "GNF" : <span className="sr-only">AOM</span>}
            {unit && (
              <>
                {unit}
              </>
            )}
          </span>
        </div>
        <p className="mt-2 min-h-[18px] text-[12.5px] text-ink-soft">{meta}</p>
      </div>

      <Group title="Lire" rows={plan.read} />
      <Group title="Être alerté" rows={plan.alerts} />
      <Group title="Répondre" rows={plan.apply} />

      <a
        href={href}
        className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-lime-2 px-5 font-bold text-darker transition hover:bg-lime"
      >
        {label}
      </a>
    </article>
  );
}

// Logos fournis par Kevin le 26/12/2026 (assets/paiement), chacun dans une case blanche de même hauteur.
function PaymentPills({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-3 text-sm ${dark ? "text-white/70" : "text-ink-soft"}`}>
      <span>Payez avec</span>
      <span className="inline-flex h-14 items-center rounded-xl border border-line bg-white px-3">
        <img src={orangeMoneyLogo} alt="Orange Money" width={150} height={40} className="h-10 w-auto" />
      </span>
      <span className="inline-flex h-14 items-center rounded-xl border border-line bg-white px-2">
        <img src={momoLogo} alt="MoMo de MTN" width={40} height={40} className="h-10 w-10" />
      </span>
      <span className="inline-flex h-14 items-center rounded-xl border border-line bg-white px-4">
        <img src={visaLogo} alt="Visa" width={74} height={24} className="h-6 w-auto" />
      </span>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  tone,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode }>;
  label: string;
  tone: "dark" | "light";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex gap-1 rounded-2xl p-1.5 ${tone === "dark" ? "border border-white/15 bg-white/[0.08]" : "border border-line bg-white"}`}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition sm:px-5 ${
              tone === "dark"
                ? on
                  ? "bg-lime-2 text-darker"
                  : "text-white/75 hover:text-white"
                : on
                  ? "bg-darker text-white"
                  : "text-ink-soft hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function LaunchGift() {
  return (
    <div className="mx-auto mb-7 flex max-w-[1180px] items-center gap-4 rounded-2xl bg-amber-300 px-4 py-3 text-darker sm:justify-center sm:px-6">
      <Coin size={48} />
      <p className="text-[15px] leading-snug">
        <b>20 AOM offerts</b> à chaque entreprise vérifiée, une seule fois, du 12 janvier au 7 février.{" "}
        <span className="block sm:inline">Assez pour 1 mois de Nimba ou 3 mois de Nakry.</span>
      </p>
    </div>
  );
}

function AomSection() {
  return (
    <section aria-labelledby="aom-title" className="mx-auto mt-14 max-w-[1180px]">
      <div className="grid items-center gap-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10">
        <img src="/aom/coin-3d.webp" alt="" width={260} height={260} className="mx-auto h-44 w-44 md:h-[260px] md:w-[260px]" />
        <div>
          <h2 id="aom-title" className="font-head text-[clamp(1.7rem,3vw,2.5rem)] font-bold leading-tight tracking-[-0.02em] text-ink">
            Un seul solde pour tout payer
          </h2>
          <p className="mt-2 max-w-2xl text-[17px] leading-relaxed text-ink-soft">
            Les AOM sont les points d'AOMakity. <b className="whitespace-nowrap text-ink">1 AOM = 10 000 GNF.</b> Vous rechargez votre solde, puis vous
            l'utilisez pour votre forfait ou pour publier un appel d'offres.
          </p>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">Ils s'utilisent seulement sur AOMakity : ni transfert à un autre compte, ni remboursement en argent.</p>
        </div>
      </div>
      <h3 className="mt-9 font-head text-xl font-bold text-ink">Choisissez une recharge</h3>
      <div className="mt-4">
        <PackGrid />
      </div>
      <div className="mt-6">
        <PaymentPills />
      </div>
    </section>
  );
}

export default function TarifsAom() {
  const [params, setParams] = useSearchParams();
  const audience: Audience = params.get("pour") === "emetteurs" ? "emetteurs" : "soumissionnaires";
  const [period, setPeriod] = useState<Period>("monthly");
  const signedIn = useSignedIn();
  const launch = Date.now() < LAUNCH_END;
  const hero = HERO[audience];

  const setAudience = (next: Audience) => {
    const copy = new URLSearchParams(params);
    if (next === "emetteurs") copy.set("pour", "emetteurs");
    else copy.delete("pour");
    setParams(copy, { replace: true });
  };

  const audienceSwitch = (
    <Segmented
      tone="dark"
      label="Je cherche les tarifs pour"
      value={audience}
      onChange={setAudience}
      options={[
        { value: "soumissionnaires", label: "Je réponds aux AO" },
        { value: "emetteurs", label: "Je publie des AO" },
      ]}
    />
  );

  return (
    <div className="min-h-screen bg-[#fafbf8]">
      <PublicNav overDark />

      <main>
        {/* En-tête. Sur téléphone : texte, photo, puis le choix du public, centré (demande de Kevin). */}
        <section
          aria-labelledby="tarifs-title"
          className={`relative overflow-hidden bg-[radial-gradient(1200px_500px_at_80%_-10%,#2c3d2f,#16211a_60%)] pt-12 sm:pt-16 ${
            audience === "soumissionnaires" ? "pb-32 sm:pb-36" : "pb-4 sm:pb-6"
          }`}
        >
          <div className={`grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] ${WRAP}`}>
            <div className="lg:col-start-1 lg:row-start-1">
              <h1
                id="tarifs-title"
                key={audience}
                aria-label={audience === "emetteurs" ? "Publiez vos appels d'offres. Payez à la durée." : "Lisez gratuitement. Payez pour ne rien rater."}
                className="font-head max-w-4xl text-[clamp(2rem,4.4vw,3.6rem)] font-bold leading-[1.06] tracking-[-0.03em] text-white"
              >
                {hero.title}
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">{hero.lead}</p>
            </div>

            {/* Photo : change avec le public choisi, en fondu. */}
            <div className="relative mx-auto h-[330px] w-full max-w-[420px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[400px]">
              {(["soumissionnaires", "emetteurs"] as Audience[]).map((key) => (
                <div
                  key={key}
                  aria-hidden={key !== audience}
                  className={`absolute inset-0 transition-opacity duration-500 ${key === audience ? "opacity-100" : "pointer-events-none opacity-0"}`}
                >
                  <img
                    src={HERO[key].photo}
                    alt=""
                    width={300}
                    height={400}
                    fetchPriority={key === "soumissionnaires" ? "high" : "low"}
                    className="absolute left-1/2 top-0 h-[310px] w-[230px] -translate-x-1/2 rounded-3xl object-cover object-[center_20%] shadow-[0_20px_50px_rgba(0,0,0,0.4)] lg:left-auto lg:right-8 lg:h-[400px] lg:w-[300px] lg:translate-x-0"
                  />
                  {HERO[key].cards.map((card, i) => (
                    <div
                      key={card.title}
                      className={`absolute rounded-xl bg-white px-3 py-2 text-ink shadow-[0_8px_20px_rgba(0,0,0,0.3)] ${
                        i === 0 ? "left-0 top-10 lg:top-16" : "bottom-5 right-0 lg:bottom-10"
                      }`}
                    >
                      <p className="text-[13px] font-bold">{card.title}</p>
                      <p className="text-[11px] font-semibold text-ink-soft">{card.text}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <div className="text-center lg:col-start-1 lg:row-start-2 lg:self-start lg:text-left">{audienceSwitch}</div>
          </div>
        </section>

        {audience === "soumissionnaires" ? (
          <div className={`relative -mt-28 pb-16 sm:-mt-32 sm:pb-20 ${WRAP}`}>
            {launch && <LaunchGift />}
            <div className="mb-5 flex justify-center">
              <Segmented
                tone="light"
                label="Durée"
                value={period}
                onChange={setPeriod}
                options={[
                  { value: "monthly", label: "Mensuel" },
                  {
                    value: "annual",
                    label: (
                      <>
                        Longue durée
                        <span className="rounded-full bg-lime-2 px-2 py-0.5 text-[11px] font-bold text-darker">1 mois offert</span>
                      </>
                    ),
                  },
                ]}
              />
            </div>

            {/* Sur téléphone, Nimba d'abord, puis Nakry, puis Gratuit. */}
            <div className="mx-auto grid max-w-[1180px] grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-3 md:gap-5">
              {PLANS.map((plan) => (
                <div key={plan.key} className={`flex ${plan.key === "entreprise" ? "order-1" : plan.key === "pro" ? "order-2" : "order-3"} md:order-none`}>
                  <div className="flex w-full flex-col [&>article]:flex-1">
                    <PlanCard plan={plan} period={period} launch={launch} signedIn={signedIn} />
                  </div>
                </div>
              ))}
            </div>

            <p className="mx-auto mt-7 flex max-w-[1180px] items-center gap-3.5 rounded-2xl border border-dashed border-[#b9cba5] bg-white px-5 py-4 text-[15px] text-ink">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime/15">
                <Lock className="h-5 w-5 text-lime-deep" aria-hidden="true" />
              </span>
              <span>
                <b>Déposer une offre</b> sur un appel d'offres publié sur AOMakity est réservé aux comptes Nakry et Nimba. Lire et
                consulter reste gratuit pour tous.
              </span>
            </p>

            <AomSection />

            <ul className="mx-auto mt-8 grid max-w-[1180px] grid-cols-2 gap-3 lg:grid-cols-4">
              {TILES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-2xl border border-line bg-white p-4 text-sm text-ink-soft">
                  <Icon className="mb-2 h-5 w-5 text-lime-deep" aria-hidden="true" />
                  <b className="mb-0.5 block text-ink">{title}</b>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <PricingSection embedded footer={<PaymentPills dark />} />
        )}
      </main>

      <Footer />
    </div>
  );
}
