import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, BadgeCheck, CalendarClock, Infinity as InfinityIcon, Smartphone, Sparkles, Ticket } from "lucide-react";
import { useSignedIn } from "../../hooks/useSignedIn";
import { appHref } from "../../lib/urls";

// Tarifs de la page « Publier un AO » (26/12/2026, demande de Kevin : « sois créatif et ingénieux »).
// Un simulateur : l'émetteur choisit la durée de son avis, la frise se remplit (1 case = 15 jours = 1 crédit),
// et le prix le moins cher s'affiche avec la combinaison de packs. À droite, les packs en forme de tickets.
// Prix : PACKS de workers/payment/src/credits.ts (prix normal / lancement du 12/01 au 07/02/2027).

const PACKS = [
  { credits: 1, price: 250_000, launch: 125_000, note: "Un appel d'offres de 15 jours" },
  { credits: 2, price: 475_000, launch: 240_000, note: "Un appel d'offres de 30 jours · −5 %" },
  { credits: 4, price: 900_000, launch: 450_000, note: "Un appel d'offres de 60 jours · −10 %" },
] as const;

// Combinaison de packs la moins chère pour 1 à 4 crédits (calcul fait à la main, vérifié : 3 crédits = 2 + 1).
const BEST: Record<number, number[]> = { 1: [1], 2: [2], 3: [2, 1], 4: [4] };

const PERKS = [
  { icon: InfinityIcon, text: "Sans abonnement" },
  { icon: Sparkles, text: "Analyse des dossiers incluse" },
  { icon: CalendarClock, text: "Crédits valables 12 mois" },
  { icon: Smartphone, text: "Mobile Money, reçu par email" },
];

const gnf = (value: number) => `${value.toLocaleString("fr-FR")} GNF`;
const packOf = (credits: number) => PACKS.find((p) => p.credits === credits)!;

// embedded : utilisé sous l'en-tête de la page « Tarifs » (vue émetteurs), sans son propre titre.
// footer : bloc ajouté sous les avantages (ex. moyens de paiement sur la page « Tarifs »).
export default function PricingSection({ embedded = false, footer }: { embedded?: boolean; footer?: ReactNode }) {
  const [credits, setCredits] = useState(2);
  const signedIn = useSignedIn();
  const combo = BEST[credits];
  const launch = combo.reduce((sum, c) => sum + packOf(c).launch, 0);
  const regular = combo.reduce((sum, c) => sum + packOf(c).price, 0);
  const comboText =
    combo.length === 1
      ? `1 pack de ${combo[0]} crédit${combo[0] > 1 ? "s" : ""}`
      : combo.map((c) => `1 pack de ${c}`).join(" + ");

  return (
    <section id="tarifs" aria-labelledby="publish-prices" className="relative scroll-mt-20 overflow-hidden bg-darker text-white">
      <div aria-hidden="true" className="absolute -left-32 top-10 h-96 w-96 rounded-full bg-lime/10 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-lime/10 blur-3xl" />

      <div className={`relative mx-auto max-w-[1600px] px-5 sm:px-6 lg:px-10 2xl:px-14 ${embedded ? "pb-16 pt-6 sm:pb-24" : "py-16 sm:py-24"}`}>
        <div className={embedded ? "sr-only" : "mx-auto max-w-3xl text-center"}>
          <h2 id="publish-prices" className="font-head text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.02em]">
            Payez pour publier. <span className="italic text-lime-2">Rien de plus.</span>
          </h2>
          <p className="mt-4 text-lg text-white/70">Pas d'abonnement : vous choisissez combien de temps votre appel d'offres reste en ligne.</p>
        </div>

        <div className={`${embedded ? "mt-4" : "mt-12"} grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
          {/* Simulateur */}
          <div className="relative rounded-[2rem] bg-white p-6 text-ink shadow-2xl sm:p-9">
            <span className="absolute -right-2 -top-4 rotate-6 rounded-xl bg-amber-300 px-3 py-2 text-center text-xs font-extrabold uppercase leading-tight tracking-wide text-darker shadow-lg sm:-right-4 sm:px-4">
              −50 %
              <span className="block text-[10px] font-bold normal-case tracking-normal">du 12 janv. au 7 févr.</span>
            </span>

            <p className="text-lg font-bold">Combien de temps votre appel d'offres reste-t-il en ligne ?</p>
            <div role="radiogroup" aria-label="Durée de publication" className="mt-5 grid grid-cols-4 gap-2 sm:gap-3">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={credits === n}
                  onClick={() => setCredits(n)}
                  className={`min-h-12 rounded-2xl border-2 font-head text-lg font-bold transition sm:text-xl ${
                    credits === n ? "border-darker bg-darker text-lime-2" : "border-line bg-white text-ink hover:border-ink/40"
                  }`}
                >
                  {n * 15} j
                </button>
              ))}
            </div>

            {/* Frise : 4 cases de 15 jours, chaque case remplie = 1 crédit */}
            <div className="mt-8">
              <div className="flex justify-between text-xs font-semibold text-ink-soft">
                <span>Publication</span>
                <span>60 jours</span>
              </div>
              <ol className="mt-2 grid grid-cols-4 gap-1.5" aria-label={`${credits} crédit${credits > 1 ? "s" : ""}`}>
                {[1, 2, 3, 4].map((n) => {
                  const on = n <= credits;
                  return (
                    <li
                      key={n}
                      className={`relative flex h-16 flex-col items-center justify-center rounded-xl text-xs font-bold transition-all duration-300 ${
                        on ? "bg-lime text-darker" : "border border-dashed border-line bg-surface text-ink-soft/60"
                      }`}
                      style={{ transitionDelay: on ? `${(n - 1) * 70}ms` : "0ms" }}
                    >
                      <Ticket className="h-4 w-4" aria-hidden="true" />
                      <span className="mt-1">{on ? "1 crédit" : "15 j"}</span>
                      {n === credits && (
                        <span className="absolute -bottom-6 right-0 whitespace-nowrap text-[11px] font-bold text-lime-deep">Date limite ▲</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="mt-10 flex flex-col gap-5 border-t border-line pt-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-ink-soft">
                  {credits} crédit{credits > 1 ? "s" : ""} · {comboText}
                </p>
                <p className="mt-1 text-sm text-ink-soft line-through">{gnf(regular)}</p>
                <p className="font-head text-[clamp(2rem,4vw,2.75rem)] font-bold leading-none text-lime-deep" aria-live="polite">
                  {gnf(launch)}
                </p>
                <p className="mt-1 text-xs text-ink-soft">Prix de lancement, pour un appel d'offres de {credits * 15} jours</p>
              </div>
              <a
                href={appHref(signedIn ? "/app" : "/inscription?espace=emetteur")}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-darker px-6 font-semibold text-white transition hover:bg-ink"
              >
                {signedIn ? "Ouvrir mon espace" : "Créer mon compte"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Packs en tickets */}
          <div className="flex flex-col gap-4">
            {PACKS.map(({ credits: n, price, launch: lp, note }) => {
              const active = BEST[credits].includes(n);
              return (
                <div
                  key={n}
                  className={`relative flex overflow-hidden rounded-2xl transition ${
                    active ? "bg-lime text-darker" : "bg-white/[0.06] text-white ring-1 ring-white/10"
                  }`}
                >
                  <div className="flex w-20 shrink-0 flex-col items-center justify-center py-5 sm:w-28">
                    <span className="font-head text-4xl font-bold leading-none">{n}</span>
                    <span className="mt-1 text-xs font-semibold">crédit{n > 1 ? "s" : ""}</span>
                  </div>
                  {/* Perforation du ticket */}
                  <div aria-hidden="true" className="relative w-0 border-l-2 border-dashed border-current opacity-30">
                    <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-darker" />
                    <span className="absolute -bottom-3 -left-3 h-6 w-6 rounded-full bg-darker" />
                  </div>
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 py-5 sm:px-5">
                    <div className="min-w-0">
                      <p className={`text-sm ${active ? "text-darker/70" : "text-white/60"}`}>{note}</p>
                      <p className={`mt-1 text-xs line-through ${active ? "text-darker/60" : "text-white/40"}`}>{gnf(price)}</p>
                    </div>
                    <p className="whitespace-nowrap font-head text-lg font-bold sm:text-2xl">{gnf(lp)}</p>
                  </div>
                </div>
              );
            })}
            <p className="flex items-start gap-2 px-1 text-sm text-white/60">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-lime-2" aria-hidden="true" />
              Un report de date limite coûte seulement les jours ajoutés. Crédits non remboursables, même en cas d'annulation.
            </p>
          </div>
        </div>

        <ul className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PERKS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 text-[14.5px] text-white/80 ring-1 ring-white/10">
              <Icon className="h-5 w-5 shrink-0 text-lime-2" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </section>
  );
}
