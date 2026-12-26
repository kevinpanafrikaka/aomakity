import { useState } from "react";
import { ArrowRight, BadgeCheck, ChevronDown, Eye, FileUp, Gavel, Inbox, ListChecks, Quote, Scale, ShieldCheck, Sparkles, Trophy, UserCheck } from "lucide-react";
import PublicNav from "../components/landing/PublicNav";
import Footer from "../components/Footer";
import { useSignedIn } from "../hooks/useSignedIn";
import { appHref } from "../lib/urls";

// Page « Publier un AO » (26/12/2026), pour les émetteurs (ONG, projets, entreprises, institutions).
// Décisions de Kevin du 26/12 : un AO publié sur AOMakity se dépose EXCLUSIVEMENT sur AOMakity ; la publication
// n'ouvre aux émetteurs que lorsque le dépôt en ligne fonctionne (d'où « Ouverture prochaine ») ; la note est
// visible par le candidat si l'émetteur le décide ; seuls les comptes payants postulent. Prix des crédits : ceux de
// workers/payment/src/credits.ts (PACKS). La page évolue avec l'Espace émetteur.

const JOURNEY = [
  { icon: BadgeCheck, title: "Compte vérifié", text: "Votre organisation est vérifiée avant sa première publication." },
  { icon: FileUp, title: "Publication", text: "Avis en PDF, date limite, pièces demandées, grille d'évaluation." },
  { icon: Inbox, title: "Dépôt en ligne", text: "Les candidats déposent leur dossier sur AOMakity, pièce par pièce." },
  { icon: Sparkles, title: "Analyse assistée", text: "Après la date limite, l'IA propose un pré-classement justifié." },
  { icon: Trophy, title: "Décision et résultat", text: "Vous décidez, et le résultat est publié." },
];

const AI_POINTS = [
  {
    icon: ListChecks,
    title: "Une grille connue d'avance",
    text: "Critères, points et critères éliminatoires sont fixés à la publication et affichés aux candidats.",
  },
  {
    icon: Scale,
    title: "Tous les dossiers en même temps",
    text: "Rien n'est lu avant la date limite. Ensuite, chaque dossier passe par la même grille et le même modèle.",
  },
  {
    icon: Quote,
    title: "Chaque note justifiée",
    text: "Chaque point attribué renvoie à un extrait du dossier (page, phrase). Vous vérifiez et corrigez.",
  },
  {
    icon: Gavel,
    title: "Vous décidez",
    text: "L'IA propose un pré-classement indicatif. Le prix est calculé par une formule. La décision reste la vôtre.",
  },
  {
    icon: Eye,
    title: "Des résultats publiés",
    text: "Le résultat est publié sur AOMakity. Vous choisissez si chaque candidat peut voir sa note.",
  },
];

const DURATIONS = [
  { days: 15, credits: 1 },
  { days: 30, credits: 2 },
  { days: 45, credits: 3 },
  { days: 60, credits: 4 },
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

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center justify-between gap-4 py-4 text-left"
      >
        <span className="text-[16.5px] font-bold text-ink">{q}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && <p className="pb-5 text-[15.5px] leading-relaxed text-ink-soft">{a}</p>}
    </li>
  );
}

export default function PublishPage() {
  const signedIn = useSignedIn();
  const accountHref = appHref(signedIn ? "/app" : "/inscription");

  return (
    <div className="min-h-screen bg-[#f7f9f5]">
      <PublicNav overDark />

      <main>
        {/* En-tête : promesse + parcours complet à droite. */}
        <section aria-labelledby="publish-title" className="relative overflow-hidden bg-darker pb-16 pt-14 sm:pb-20 sm:pt-20">
          <div className="relative mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)] items-center gap-12 px-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:px-10 xl:grid-cols-[minmax(0,1fr)_500px] 2xl:px-14">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-lime/40 bg-lime/10 px-3 py-1 text-sm font-semibold text-lime-2">
                <span className="h-2 w-2 rounded-full bg-lime-2" aria-hidden="true" />
                Espace émetteur · ouverture prochaine
              </p>
              <h1
                id="publish-title"
                className="font-head mt-5 max-w-4xl text-[clamp(2rem,4.4vw,3.75rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white lg:text-[clamp(2.5rem,3.5vw,3.5rem)]"
              >
                Publiez votre appel d'offres, <span className="italic text-lime-2">recevez les dossiers</span> au même endroit.
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">
                Votre avis est vu par les entreprises qui suivent votre secteur et votre région. Elles déposent leur dossier
                sur AOMakity, et l'IA vous aide à les analyser, de façon transparente.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a
                  href={accountHref}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime px-6 font-semibold text-darker transition hover:bg-lime-2"
                >
                  {signedIn ? "Ouvrir mon espace" : "Créer mon compte"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="#tarifs"
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 px-6 font-semibold text-white transition hover:border-white/60"
                >
                  Voir les tarifs
                </a>
              </div>
            </div>

            <ol aria-label="Le parcours d'un appel d'offres publié sur AOMakity" className="relative rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-7">
              <span aria-hidden="true" className="absolute bottom-12 left-[2.95rem] top-12 w-px bg-gradient-to-b from-lime/60 via-lime/25 to-lime/0 sm:left-[3.2rem]" />
              {JOURNEY.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className={`relative flex gap-4 ${i > 0 ? "mt-5" : ""}`}>
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-darker ring-1 ring-lime/40">
                    <Icon className="h-5 w-5 text-lime-2" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="font-bold text-white">
                      <span className="mr-1.5 text-lime-2/70">{i + 1}.</span>
                      {title}
                    </p>
                    <p className="mt-0.5 text-[14.5px] leading-snug text-white/65">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* L'IA assiste, l'émetteur décide. */}
        <section aria-labelledby="publish-ai" className="mx-auto max-w-[1600px] px-5 py-14 sm:px-6 sm:py-20 lg:px-10 2xl:px-14">
          <div className="max-w-3xl">
            <h2 id="publish-ai" className="font-head text-3xl font-bold text-ink sm:text-4xl">
              L'IA vous assiste, vous décidez
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-ink-soft">
              Analyser des dizaines de dossiers prend des jours. L'IA fait le premier tri, et vous montre toujours sur quoi
              elle s'appuie.
            </p>
          </div>
          <ul className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {AI_POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-line bg-white p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime/15 text-lime-deep">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 !font-sans text-lg font-bold text-ink">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Tarifs en crédits. */}
        <section id="tarifs" aria-labelledby="publish-prices" className="scroll-mt-20 border-y border-line bg-white">
          <div className="mx-auto max-w-[1600px] px-5 py-14 sm:px-6 sm:py-20 lg:px-10 2xl:px-14">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
              <div>
                <h2 id="publish-prices" className="font-head text-3xl font-bold text-ink sm:text-4xl">
                  Vous payez la durée de publication
                </h2>
                <p className="mt-3 text-lg leading-relaxed text-ink-soft">
                  1 crédit = 15 jours en ligne, jusqu'à la date limite. L'analyse des dossiers est incluse.
                </p>
                <table className="mt-6 w-full max-w-md text-left text-[15px]">
                  <caption className="sr-only">Crédits nécessaires selon la durée</caption>
                  <thead>
                    <tr className="border-b border-line text-sm text-ink-soft">
                      <th scope="col" className="py-2 font-semibold">Durée en ligne</th>
                      <th scope="col" className="py-2 text-right font-semibold">Crédits</th>
                    </tr>
                  </thead>
                  <tbody>
                    {DURATIONS.map(({ days, credits }) => (
                      <tr key={days} className="border-b border-line last:border-b-0">
                        <td className="py-2.5 text-ink">{days} jours</td>
                        <td className="py-2.5 text-right font-bold text-ink">{credits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-4 text-sm leading-relaxed text-ink-soft">
                  Crédits valables 12 mois après votre dernier achat (chaque achat prolonge tout le solde), non remboursables.
                </p>
              </div>

              <div>
                <p className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">
                  Lancement : −50 % du 12 janvier au 7 février 2027
                </p>
                <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                  {PACKS.map(({ credits, price, launch, note }) => (
                    <li
                      key={credits}
                      className={`flex flex-col rounded-2xl border p-6 ${credits === 2 ? "border-lime bg-lime/[0.06]" : "border-line bg-[#f7f9f5]"}`}
                    >
                      <p className="font-head text-2xl font-bold text-ink">
                        {credits} crédit{credits > 1 ? "s" : ""}
                      </p>
                      <p className="mt-1 text-sm text-ink-soft">{note}</p>
                      <p className="mt-5 text-sm text-ink-soft line-through">{gnf(price)}</p>
                      <p className="font-head text-[1.7rem] font-bold leading-tight text-lime-deep">{gnf(launch)}</p>
                      <p className="mt-1 text-xs text-ink-soft">prix de lancement</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-ink-soft">
                  Paiement par Mobile Money. Un reçu au nom de votre organisation est envoyé par email.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Questions fréquentes + bouton final. */}
        <section aria-labelledby="publish-faq" className="mx-auto max-w-[1600px] px-5 py-14 sm:px-6 sm:py-20 lg:px-10 2xl:px-14">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
            <div>
              <h2 id="publish-faq" className="font-head text-3xl font-bold text-ink sm:text-4xl">
                Questions fréquentes
              </h2>
              <ul className="mt-6 rounded-2xl border border-line bg-white px-5 sm:px-6">
                {FAQ.map((item) => (
                  <FaqItem key={item.q} {...item} />
                ))}
              </ul>
            </div>
            <div className="self-start rounded-3xl bg-darker p-7 text-white sm:p-9">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lime/15 text-lime-2">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-head mt-5 text-2xl font-bold leading-tight sm:text-3xl">Préparez votre compte dès maintenant</h2>
              <p className="mt-3 leading-relaxed text-white/75">
                L'Espace émetteur ouvre prochainement. Créez votre compte aujourd'hui : il sera prêt le jour de l'ouverture.
              </p>
              <a
                href={accountHref}
                className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime px-6 font-semibold text-darker transition hover:bg-lime-2"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                {signedIn ? "Ouvrir mon espace" : "Créer mon compte"}
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
