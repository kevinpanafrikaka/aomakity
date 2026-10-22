import { useState } from "react";
import Button from "./Button";
import SectionHeading from "./SectionHeading";

type Billing = "monthly" | "annual";

// Annuel = 11 mois facturés (1 mois offert), décision du 27/09/2026 avec Kevin.
const PLANS = [
  {
    name: "Free",
    priceMonthly: "0",
    priceAnnual: "0",
    description: "Pour découvrir la plateforme",
    features: [
      "Navigation illimitée des appels d'offres",
      "Résumés générés par IA",
      "Recherche et filtres",
      "Favoris",
    ],
    highlighted: false,
    annualDiscount: false,
    cta: "Commencer gratuitement",
  },
  {
    name: "Pro",
    priceMonthly: "79 000",
    priceAnnual: "869 000",
    description: "Pour ne rater aucune opportunité",
    features: [
      "Tout Free",
      "Rapport quotidien par email, à l'heure de ton choix",
      "3 secteurs suivis",
      "2 régions au choix",
      "Appels d'offres nationaux inclus",
      "2 comptes : toi et un collègue",
    ],
    highlighted: true,
    annualDiscount: true,
    cta: "Passer à Pro",
  },
  {
    name: "Entreprise",
    priceMonthly: "159 000",
    priceAnnual: "1 749 000",
    description: "Pour une veille sans limite",
    features: [
      "Tout Pro",
      "Secteurs et régions illimités",
      "Alertes email instantanées",
      "Export CSV des appels d'offres",
      "AOM Awards : résultats des marchés",
      "Jusqu'à 4 comptes",
    ],
    highlighted: false,
    annualDiscount: true,
    cta: "Passer à Entreprise",
  },
];

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [selected, setSelected] = useState<string | null>("Pro");

  return (
    <section id="tarifs" className="bg-darker px-6 lg:px-10 2xl:px-14 py-24">
      <div className="mx-auto max-w-[1600px]">
        <SectionHeading
          badge="Nos forfaits"
          pre="Des tarifs"
          highlight="transparents"
          dark
          tone="lime-2"
          align="left"
        />
        <p className="mt-5 max-w-2xl text-left text-white/70">
          Commence gratuitement. Passe à Pro ou Entreprise pour recevoir tes alertes.
        </p>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex rounded border border-white/20 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              className={`rounded px-4 py-2 text-sm font-semibold ${
                billing === "monthly" ? "bg-lime text-ink" : "text-white/70"
              }`}
            >
              Mensuel
            </button>
            <button
              type="button"
              onClick={() => setBilling("annual")}
              className={`rounded px-4 py-2 text-sm font-semibold ${
                billing === "annual" ? "bg-lime text-ink" : "text-white/70"
              }`}
            >
              Annuel
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              onClick={() => setSelected(plan.name)}
              className={`relative flex cursor-pointer flex-col rounded-2xl border border-white/10 bg-white/5 p-8 transition-shadow duration-150 ${
                selected === plan.name ? "ring-2 ring-lime shadow-[0_0_28px_rgba(124,179,66,0.35)]" : ""
              }`}
            >
              {plan.highlighted && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded border border-lime bg-darker px-3 py-1 text-xs font-bold uppercase tracking-wide text-lime">
                  Recommandé
                </span>
              )}
              <div className="flex items-center justify-center gap-2">
                <h3 className="font-head text-lg font-semibold text-white">{plan.name}</h3>
                {plan.annualDiscount && billing === "annual" && (
                  <span className="inline-block rounded border border-lime-2 px-2 py-1 text-xs font-bold uppercase tracking-wide text-lime-2">
                    1 mois offert
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-white/60">{plan.description}</p>

              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-head text-3xl font-bold text-white">
                  {plan.name === "Free" ? plan.priceMonthly : billing === "monthly" ? plan.priceMonthly : plan.priceAnnual}
                </span>
                <span className="text-sm text-white/60">
                  GNF/{plan.name === "Free" || billing === "monthly" ? "mois" : "an"}
                </span>
              </div>

              <ul className="mt-6 space-y-3 text-sm text-white/70">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span className="text-lime">✓</span>
                    {feature}
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-8">
                <Button
                  href={plan.name === "Free" ? "/inscription" : `/abonnement?plan=${plan.name === "Pro" ? "pro" : "entreprise"}&period=${billing === "annual" ? "annual" : "monthly"}`}
                  className="w-full"
                >
                  {plan.cta}
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-8 py-6 md:flex-row">
          <div>
            <h3 className="font-head text-lg font-semibold text-white">Besoin de plus ?</h3>
            <p className="mt-1 text-sm text-white/60">Pour les grandes organisations : parlons-en.</p>
          </div>
          <Button href="mailto:kevinkandet05@gmail.com" variant="secondary" className="shrink-0">
            Nous contacter
          </Button>
        </div>
      </div>
    </section>
  );
}
