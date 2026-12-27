import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, BadgeCheck, CalendarClock, Infinity as InfinityIcon, Smartphone, Sparkles } from "lucide-react";
import { useSignedIn } from "../../hooks/useSignedIn";
import { appHref } from "../../lib/urls";
import { Amount, Coin, PackGrid } from "../aom/Aom";
import { GIFT_AOM, GNF_PER_AOM, PUBLISH_COST, cheapest, giftAnnounced, gnf } from "../../lib/aom";

// Tarifs de la page « Publier un AO » (26/12/2026, demande de Kevin : « sois créatif et ingénieux »).
// Un simulateur : l'émetteur choisit la durée de son avis, la frise se remplit (1 case = 15 jours = 25 AOM), et la
// recharge la moins chère s'affiche. À droite, les 4 packs (lib/aom.ts). Pendant le lancement, les 20 AOM offerts sont déduits.

const PERKS = [
  { icon: InfinityIcon, text: "Sans abonnement" },
  { icon: Sparkles, text: "Analyse des dossiers incluse" },
  { icon: null, text: "Le même solde que vos forfaits" },
  { icon: Smartphone, text: "Mobile Money, reçu par email" },
];

// embedded : utilisé sous l'en-tête de la page « Tarifs » (vue émetteurs), sans son propre titre.
// footer : bloc ajouté sous les avantages (ex. moyens de paiement sur la page « Tarifs »).
export default function PricingSection({ embedded = false, footer }: { embedded?: boolean; footer?: ReactNode }) {
  const [slices, setSlices] = useState(2);
  const signedIn = useSignedIn();
  const cost = slices * PUBLISH_COST;
  const gift = giftAnnounced();
  const missing = cost - (gift ? GIFT_AOM : 0);
  const plan = cheapest(missing);
  const pay = plan.reduce((sum, x) => sum + x.price, 0);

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
            {gift && <span className="absolute -right-2 -top-5 rotate-6 rounded-xl bg-amber-300 px-3 py-2 text-center text-xs font-extrabold leading-tight text-darker shadow-lg sm:-right-4 sm:px-4">
              20 AOM offerts
              <span className="block text-[10px] font-bold">du 12 janv. au 7 févr.</span>
            </span>}

            <p className="text-lg font-bold">Combien de temps votre appel d'offres reste-t-il en ligne ?</p>
            <div role="radiogroup" aria-label="Durée de publication" className="mt-5 grid grid-cols-4 gap-2 sm:gap-3">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={slices === n}
                  onClick={() => setSlices(n)}
                  className={`min-h-12 rounded-2xl border-2 font-head text-lg font-bold transition sm:text-xl ${
                    slices === n ? "border-darker bg-darker text-lime-2" : "border-line bg-white text-ink hover:border-ink/40"
                  }`}
                >
                  {n * 15} j
                </button>
              ))}
            </div>

            {/* Frise : 4 cases de 15 jours, chaque case remplie = 25 AOM */}
            <div className="mt-8">
              <div className="flex justify-between text-xs font-semibold text-ink-soft">
                <span>Publication</span>
                <span>60 jours</span>
              </div>
              <ol className="mt-2 grid grid-cols-4 gap-1.5" aria-label={`${cost} AOM`}>
                {[1, 2, 3, 4].map((n) => {
                  const on = n <= slices;
                  return (
                    <li
                      key={n}
                      className={`relative flex h-16 flex-col items-center justify-center rounded-xl text-xs font-bold transition-all duration-300 ${
                        on ? "bg-lime text-darker" : "border border-dashed border-line bg-surface text-ink-soft/60"
                      }`}
                      style={{ transitionDelay: on ? `${(n - 1) * 70}ms` : "0ms" }}
                    >
                      {on ? (
                        <Amount value={PUBLISH_COST} coin={32} className="text-base" />
                      ) : (
                        <>
                          <CalendarClock className="h-4 w-4" aria-hidden="true" />
                          <span className="mt-1">15 j</span>
                        </>
                      )}
                      {n === slices && (
                        <span className="absolute -bottom-6 right-0 whitespace-nowrap text-[11px] font-bold text-lime-deep">Date limite ▲</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="mt-10 flex flex-col gap-5 border-t border-line pt-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-head text-[clamp(2.25rem,4vw,2.75rem)] font-bold leading-none text-lime-deep" aria-live="polite">
                  <Amount value={cost} coin={58} className="gap-2.5" />
                </p>
                <p className="mt-2 text-sm font-semibold text-ink-soft">= {gnf(cost * GNF_PER_AOM)} GNF, pour un appel d'offres de {slices * 15} jours</p>
                <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-sm text-ink">
                  {gift ? (
                    <>Avec vos {GIFT_AOM} AOM offerts, il manque <b>{missing} AOM</b> : rechargez <b className="whitespace-nowrap">{gnf(pay)} GNF</b>.</>
                  ) : (
                    <>Recharge conseillée : <b className="whitespace-nowrap">{gnf(pay)} GNF</b>.</>
                  )}
                </p>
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

          {/* Combien recharger */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4 rounded-[2rem] bg-white/[0.06] p-5 sm:gap-5 sm:p-6 ring-1 ring-white/10">
              <img src="/aom/coin-3d.webp" alt="" width={130} height={130} className="h-24 w-24 shrink-0 sm:h-32 sm:w-32" />
              <div>
                <p className="font-head whitespace-nowrap text-xl font-bold sm:text-2xl">1 AOM = 10 000 GNF</p>
                <p className="mt-1 text-[15px] leading-relaxed text-white/70">Les AOM sont les points d'AOMakity. Vous rechargez votre solde, puis vous publiez.</p>
              </div>
            </div>
            <PackGrid dark />
            <p className="flex items-start gap-2 px-1 text-sm text-white/60">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-lime-2" aria-hidden="true" />
              Un report de date limite coûte seulement les jours ajoutés. AOM non remboursables, même en cas d'annulation.
            </p>
          </div>
        </div>

        <ul className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PERKS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 text-[14.5px] text-white/80 ring-1 ring-white/10">
              {Icon ? <Icon className="h-5 w-5 shrink-0 text-lime-2" aria-hidden="true" /> : <Coin size={30} />}
              {text}
            </li>
          ))}
        </ul>
        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </section>
  );
}
