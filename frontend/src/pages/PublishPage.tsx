import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronDown,
  FileUp,
  Gavel,
  Inbox,
  Megaphone,
  Search,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import PublishVisual, { RANKING } from "../components/landing/PublishVisual";
import PublicNav from "../components/landing/PublicNav";
import Footer from "../components/Footer";
import { useSignedIn } from "../hooks/useSignedIn";
import { appHref } from "../lib/urls";

// Page « Publier un AO » (26/12/2026), pour les émetteurs. Structure inspirée de solutions.mansatalents.com
// (demande de Kevin) : hero, 5 étapes numérotées, IA, diffusion, tarifs en crédits, FAQ, appel final.
// Décisions de Kevin du 26/12 : dépôt EXCLUSIVEMENT sur AOMakity ; publication ouverte quand le dépôt en ligne
// marche (d'où « ouvre prochainement » dans l'appel final) ; note visible par le candidat si l'émetteur le décide ;
// seuls les comptes payants postulent. Prix : PACKS de workers/payment/src/credits.ts.

const STEPS = [
  { icon: FileUp, title: "Un avis en ligne en quelques minutes.", text: "Déposez le PDF, la date limite, les pièces demandées et votre grille d'évaluation." },
  { icon: Inbox, title: "Chaque dossier à sa place.", text: "Les candidats déposent sur AOMakity, une pièce par emplacement. Un dossier incomplet ne part pas." },
  { icon: Sparkles, title: "Les critères, pas les impressions.", text: "Après la date limite, l'IA note chaque dossier sur votre grille et justifie chaque point." },
  { icon: Gavel, title: "Vous gardez la main.", text: "Vous vérifiez, vous corrigez, vous retenez ou écartez. La décision reste la vôtre." },
  { icon: Trophy, title: "Un résultat publié, en toute clarté.", text: "Le résultat paraît sur AOMakity. Vous choisissez si chaque candidat voit sa note." },
];

const AI_STEPS = [
  { title: "L'IA lit chaque dossier", text: "Tous en même temps, et seulement après la date limite." },
  { title: "Elle le compare à votre grille", text: "Critère par critère, avec un extrait du dossier pour chaque point." },
  { title: "Vous voyez qui retenir", text: "Un pré-classement indicatif que vous vérifiez. Le prix est calculé par une formule." },
];

const CHANNELS = [
  { icon: BellRing, title: "Les alertes des abonnés", text: "Les entreprises qui suivent votre secteur et votre région sont prévenues par email et sur leur téléphone." },
  { icon: Search, title: "Le fil d'AOMakity", text: "Votre avis est résumé et rejoint le fil où les entreprises cherchent chaque jour leurs marchés." },
  { icon: Share2, title: "Le partage", text: "Un lien à transmettre par WhatsApp ou par email à vos fournisseurs habituels." },
];

const PERKS = [
  "Pas d'abonnement : vous payez quand vous publiez.",
  "1 crédit = 15 jours en ligne, jusqu'à 4 crédits pour 60 jours.",
  "Analyse des dossiers incluse, sans frais en plus.",
  "Crédits valables 12 mois, prolongés à chaque achat.",
  "Paiement Mobile Money, reçu au nom de votre organisation.",
];

const PACKS = [
  { credits: 1, price: 250_000, launch: 125_000, note: "Un AO de 15 jours" },
  { credits: 2, price: 475_000, launch: 240_000, note: "Un AO de 30 jours · −5 %" },
  { credits: 4, price: 900_000, launch: 450_000, note: "Un AO de 60 jours · −10 %" },
];

const FAQ = [
  {
    q: "Qui peut publier ?",
    a: "Les ONG, les projets financés par des bailleurs, les entreprises privées et les institutions. Chaque organisation a un seul compte, vérifié par AOMakity avant sa première publication.",
  },
  {
    q: "Qui peut déposer une candidature ?",
    a: "Les entreprises et consultants abonnés à AOMakity (forfaits Pro et Entreprise). Les comptes gratuits voient l'avis mais ne peuvent pas déposer de dossier.",
  },
  {
    q: "Les dossiers sont-ils protégés ?",
    a: "Ils sont rangés dans un espace privé, accessible à votre seule organisation, et ne sont ouverts qu'après la date limite. Un candidat peut remplacer une pièce jusqu'à la date limite, puis son dossier est verrouillé.",
  },
  {
    q: "Et si je dois reporter la date limite ?",
    a: "C'est possible : vous payez seulement les crédits de la durée ajoutée. Les crédits ne sont pas remboursables, même en cas d'annulation.",
  },
];

const gnf = (value: number) => `${value.toLocaleString("fr-FR")} GNF`;
const WRAP = "mx-auto max-w-[1600px] px-5 sm:px-6 lg:px-10 2xl:px-14";

function SectionTitle({ id, kicker, children, center = false }: { id: string; kicker: string; children: ReactNode; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className="text-sm font-bold uppercase tracking-[0.14em] text-lime-deep">{kicker}</p>
      <h2 id={id} className="font-head mt-3 text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.02em] text-ink">
        {children}
      </h2>
    </div>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-2xl border border-line bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-16 w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6"
      >
        <span className="text-[16.5px] font-bold text-ink">{q}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <p className="px-5 pb-5 text-[15.5px] leading-relaxed text-ink-soft sm:px-6">{a}</p>}
    </li>
  );
}

export default function PublishPage() {
  const signedIn = useSignedIn();
  const accountHref = appHref(signedIn ? "/app" : "/inscription");
  const accountLabel = signedIn ? "Ouvrir mon espace" : "Créer un compte émetteur";

  const ctas = (
    <div className="mt-8 flex flex-col gap-3 sm:flex-row">
      <a href={accountHref} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime px-6 font-semibold text-darker transition hover:bg-lime-2">
        {accountLabel}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
      <a href="#tarifs" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-6 font-semibold text-white transition hover:border-white/60">
        Voir les tarifs
      </a>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <PublicNav overDark />

      <main>
        {/* 1. Hero. Sur téléphone, le visuel passe entre le texte et les boutons (demande de Kevin). */}
        <section aria-labelledby="publish-title" className="relative overflow-hidden bg-darker pb-16 pt-14 sm:pb-20 sm:pt-20">
          <div className={`relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 xl:grid-cols-[minmax(0,1fr)_480px] xl:gap-20 ${WRAP}`}>
            <div>
              <h1
                id="publish-title"
                className="font-head max-w-4xl text-[clamp(2rem,4.4vw,3.75rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white lg:text-[clamp(2.5rem,3.5vw,3.5rem)]"
              >
                Publiez votre appel d'offres, <span className="italic text-lime-2">recevez les dossiers</span> au même endroit.
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">
                Votre avis est vu par les entreprises qui suivent votre secteur et votre région. Elles déposent leur dossier
                sur AOMakity, et l'IA vous aide à les analyser, de façon transparente.
              </p>
              <PublishVisual inline />
              {ctas}
            </div>
            <PublishVisual />
          </div>
        </section>

        {/* 2. Le parcours en 5 étapes numérotées. */}
        <section aria-labelledby="publish-steps" className={`py-16 sm:py-24 ${WRAP}`}>
          <SectionTitle id="publish-steps" kicker="La plateforme" center>
            Tout votre appel d'offres, au même endroit.
          </SectionTitle>
          <ol className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="group relative flex flex-col rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-1 hover:shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime/15 text-lime-deep transition group-hover:bg-lime group-hover:text-darker">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="font-head text-3xl font-bold text-ink/10">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <h3 className="mt-6 !font-sans text-[17px] font-bold leading-snug text-ink">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 3. L'IA : visuel du classement à gauche, 3 étapes à droite. */}
        <section aria-labelledby="publish-ai" className="bg-white">
          <div className={`grid grid-cols-[minmax(0,1fr)] items-center gap-12 py-16 sm:py-24 lg:grid-cols-2 lg:gap-20 ${WRAP}`}>
            <div aria-hidden="true" className="relative order-2 lg:order-1">
              <div className="absolute -inset-4 rounded-[2rem] bg-[#eaf2df] sm:-inset-6" />
              <div className="relative rounded-2xl bg-white p-5 shadow-2xl ring-1 ring-black/5 sm:p-7">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime-deep">
                  <Sparkles className="h-3.5 w-3.5" />
                  Pré-classement de l'IA
                </p>
                <ul className="mt-4 space-y-4">
                  {RANKING.map((r, i) => (
                    <li key={r.name}>
                      <div className="flex items-center justify-between gap-2 text-[14.5px]">
                        <span className="font-semibold text-ink">{r.name}</span>
                        <span className="flex items-center gap-2 text-ink-soft">
                          <b className="font-head text-lg text-ink">{r.score}</b>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.chip}`}>{r.label}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface">
                        <div className={`publish-bar h-full rounded-full ${r.bar}`} style={{ width: `${r.score}%`, "--d": `${200 + i * 150}ms` } as CSSProperties} />
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 rounded-xl border border-line bg-[#f7f9f5] p-4 text-[13.5px] leading-relaxed text-ink-soft">
                  <p className="font-bold text-ink">Expérience similaire · 18/20</p>
                  <p className="mt-1">« Trois marchés de fourniture informatique livrés entre 2023 et 2025… »</p>
                  <p className="mt-1 text-xs">Extrait du dossier, page 4</p>
                </div>
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <SectionTitle id="publish-ai" kicker="Analyse assistée par l'IA">
                Les meilleurs dossiers, en haut de la liste.
              </SectionTitle>
              <ol className="mt-8 space-y-6">
                {AI_STEPS.map(({ title, text }, i) => (
                  <li key={title} className="flex gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-darker font-head text-lg font-bold text-lime-2">{i + 1}</span>
                    <div>
                      <p className="text-lg font-bold text-ink">{title}</p>
                      <p className="mt-1 text-[15.5px] leading-relaxed text-ink-soft">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-8 border-l-4 border-lime pl-4 text-[15px] leading-relaxed text-ink-soft">
                La grille d'évaluation est fixée à la publication et affichée aux candidats. Personne n'est noté avant les autres.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Diffusion. */}
        <section aria-labelledby="publish-reach" className={`py-16 sm:py-24 ${WRAP}`}>
          <SectionTitle id="publish-reach" kicker="Diffusion" center>
            Votre avis, là où sont les entreprises.
          </SectionTitle>
          <ul className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
            {CHANNELS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-3xl border border-line bg-white p-7">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-darker text-lime-2">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 !font-sans text-lg font-bold text-ink">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* 5. Tarifs : « Payez pour publier », avantages à gauche, packs à droite. */}
        <section id="tarifs" aria-labelledby="publish-prices" className="scroll-mt-20 bg-darker text-white">
          <div className={`grid grid-cols-[minmax(0,1fr)] gap-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16 ${WRAP}`}>
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-lime-2">Tarifs</p>
              <h2 id="publish-prices" className="font-head mt-3 text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.02em]">
                Payez pour publier. Rien de plus.
              </h2>
              <p className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-lime px-5 py-3 font-head text-2xl font-bold text-darker">
                1 crédit = 15 jours
              </p>
              <ul className="mt-7 space-y-3">
                {PERKS.map((perk) => (
                  <li key={perk} className="flex gap-3 text-[15.5px] leading-relaxed text-white/80">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-lime-2" aria-hidden="true" />
                    {perk}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-darker">
                <Megaphone className="h-4 w-4" aria-hidden="true" />
                Lancement : −50 % du 12 janvier au 7 février 2027
              </p>
              <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                {PACKS.map(({ credits, price, launch, note }) => (
                  <li
                    key={credits}
                    className={`flex flex-col rounded-3xl p-6 ${credits === 2 ? "bg-white text-ink ring-4 ring-lime" : "bg-white/[0.06] ring-1 ring-white/10"}`}
                  >
                    <p className="font-head text-2xl font-bold">
                      {credits} crédit{credits > 1 ? "s" : ""}
                    </p>
                    <p className={`mt-1 text-sm ${credits === 2 ? "text-ink-soft" : "text-white/60"}`}>{note}</p>
                    <p className={`mt-6 text-sm line-through ${credits === 2 ? "text-ink-soft" : "text-white/50"}`}>{gnf(price)}</p>
                    <p className={`font-head text-[1.7rem] font-bold leading-tight ${credits === 2 ? "text-lime-deep" : "text-lime-2"}`}>{gnf(launch)}</p>
                    <p className={`mt-1 text-xs ${credits === 2 ? "text-ink-soft" : "text-white/50"}`}>prix de lancement</p>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-white/60">Crédits non remboursables, même en cas d'annulation.</p>
            </div>
          </div>
        </section>

        {/* 6. Questions fréquentes. */}
        <section aria-labelledby="publish-faq" className={`py-16 sm:py-24 ${WRAP}`}>
          <SectionTitle id="publish-faq" kicker="Questions fréquentes" center>
            Vos questions, nos réponses.
          </SectionTitle>
          <ul className="mx-auto mt-10 max-w-3xl space-y-3">
            {FAQ.map((item) => (
              <FaqItem key={item.q} {...item} />
            ))}
          </ul>
        </section>

        {/* 7. Appel final. */}
        <section className={`pb-16 sm:pb-24 ${WRAP}`}>
          <div className="relative overflow-hidden rounded-[2rem] bg-darker px-6 py-12 text-center text-white sm:px-12 sm:py-16">
            <div aria-hidden="true" className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-lime/15 blur-3xl" />
            <div aria-hidden="true" className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-lime/10 blur-3xl" />
            <h2 className="font-head relative mx-auto max-w-2xl text-[clamp(1.9rem,3.6vw,3rem)] font-bold leading-[1.1]">
              Votre prochain <span className="italic text-lime-2">fournisseur</span> vous attend.
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-white/75">
              L'Espace émetteur ouvre prochainement. Créez votre compte dès aujourd'hui : il sera prêt le jour de l'ouverture.
            </p>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <a href={accountHref} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime px-6 font-semibold text-darker transition hover:bg-lime-2">
                {accountLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="#tarifs" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-6 font-semibold text-white transition hover:border-white/60">
                Voir les tarifs
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
