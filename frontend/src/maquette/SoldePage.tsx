import { useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarClock, Gift, X } from "lucide-react";
import { Amount, PACKS, PackGrid, gnf, type Pack } from "./aom";

// Maquette de l'écran « Mon solde AOM », avec un compte d'exemple :
// inscrit le 12/01/2027 (+20 offerts), Nimba payé le jour même (−11), recharge de 15 AOM le 20/01 → 24 AOM.
const HISTORY = [
  { icon: ArrowDownLeft, label: "Recharge", detail: "20 janvier 2027 · 150 000 GNF · Orange Money", amount: 15, receipt: true },
  { icon: ArrowUpRight, label: "Forfait Nimba, 1 mois", detail: "12 janvier 2027 · payé avec les AOM offerts", amount: -11 },
  { icon: Gift, label: "Cadeau de lancement", detail: "12 janvier 2027", amount: 20 },
];

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors ${on ? "bg-lime" : "bg-ink-soft/40"}`}
    >
      <span className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : ""}`} />
    </button>
  );
}

function ConfirmSheet({ onClose }: { onClose: () => void }) {
  const [auto, setAuto] = useState(true);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-darker/60 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()} className="relative w-full max-w-md rounded-t-3xl bg-white p-6 text-ink sm:rounded-3xl">
        <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ink-soft hover:bg-surface">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <h2 id="confirm-title" className="pr-10 font-head text-2xl font-bold">Prolonger Nimba d'un mois ?</h2>
        <dl className="mt-5 space-y-3 text-[15px]">
          <div className="flex items-center justify-between"><dt className="text-ink-soft">Ton solde</dt><dd className="font-bold"><Amount value={24} /></dd></div>
          <div className="flex items-center justify-between"><dt className="text-ink-soft">Nimba, 1 mois</dt><dd className="font-bold"><Amount value={11} sign="−" /></dd></div>
          <div className="flex items-center justify-between border-t border-line pt-3"><dt className="font-bold">Il te restera</dt><dd className="font-head text-2xl font-bold"><Amount value={13} coin={40} /></dd></div>
        </dl>
        <p className="mt-3 text-sm text-ink-soft">Nimba sera actif jusqu'au 13 mars 2027.</p>
        <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
          <p className="text-[15px]"><b className="block">Réabonnement automatique</b><span className="text-sm text-ink-soft">11 AOM chaque mois, depuis ton solde.</span></p>
          <Switch on={auto} onChange={setAuto} label="Réabonnement automatique" />
        </div>
        <button type="button" onClick={onClose} className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-lime px-5 font-bold text-darker hover:bg-lime-2">Payer <Amount value={11} coin={32} /></button>
      </div>
    </div>
  );
}

export default function SoldePage({ openConfirm = false }: { openConfirm?: boolean }) {
  const [auto, setAuto] = useState(true);
  const [confirm, setConfirm] = useState(openConfirm);
  const [pack, setPack] = useState<Pack>(PACKS[1]);
  return (
    <div className="pb-6">
      <h1 className="sr-only">Mon solde AOM</h1>

      <section className="relative overflow-hidden rounded-2xl bg-[radial-gradient(420px_300px_at_88%_40%,#54735a,#16211a_80%)] p-6 text-white sm:p-7">
        <img src="/aom/coin-3d.webp" alt="" width={210} height={210} className="pointer-events-none absolute right-3 top-4 h-28 w-28 sm:right-5 sm:top-1/2 sm:h-[205px] sm:w-[205px] sm:-translate-y-1/2" />
        <p className="text-[15px] font-semibold text-white/75">Mon solde</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="font-head text-[64px] font-bold leading-none tracking-tight">24</span>
          <span className="sr-only">AOM</span>
        </p>
        <p className="mt-3 max-w-[15rem] text-sm leading-relaxed text-white/75 sm:max-w-xs">
          Dont <b className="text-white">9 offerts</b>, à utiliser avant le 13 mars. Ils partent en premier.
        </p>
        <a href="#recharger" className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-2 px-7 font-bold text-darker hover:bg-lime sm:w-auto">
          Recharger
        </a>
      </section>

      <section aria-labelledby="forfait" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="forfait" className="font-head text-xl font-bold text-ink">Forfait Nimba</h2>
            <p className="mt-0.5 text-[15px] text-ink-soft">Toute la Guinée · actif jusqu'au 11 février 2027</p>
          </div>
          <button type="button" onClick={() => setConfirm(true)} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-4 text-sm font-bold text-ink hover:border-lime">
            Prolonger ou changer
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-surface p-4">
          <div>
            <p className="text-[15px] font-bold text-ink">Réabonnement automatique</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
              {auto ? "Le 11 février, 11 AOM seront retirés de ton solde. On te prévient 3 jours avant." : "Ton forfait s'arrête le 11 février. Tes AOM restent sur ton solde."}
            </p>
          </div>
          <Switch on={auto} onChange={setAuto} label="Réabonnement automatique" />
        </div>
      </section>

      <section id="recharger" aria-labelledby="recharge" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="recharge" className="font-head text-xl font-bold text-ink">Recharger</h2>
          <p className="text-sm text-ink-soft">1 AOM = 10 000 GNF</p>
        </div>
        <div className="mt-5"><PackGrid selectable onSelect={setPack} /></div>
        <button type="button" className="mt-5 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-lime px-5 font-bold text-darker hover:bg-lime-2">
          Payer {gnf(pack.price)} GNF
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <p className="mt-2.5 text-center text-sm text-ink-soft">Orange Money, MoMo ou Visa. <span className="whitespace-nowrap">Ton solde passera à {24 + pack.total} AOM.</span></p>
      </section>

      <section aria-labelledby="usage" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="usage" className="font-head text-xl font-bold text-ink">À quoi servent tes AOM</h2>
        <ul className="mt-3 divide-y divide-line">
          {[
            { name: "Nakry", text: "Alertes de Conakry, 1 mois", cost: 5.5 },
            { name: "Nimba", text: "Alertes de toute la Guinée, 1 mois", cost: 11 },
            { name: "Publier un appel d'offres", text: "15 jours en ligne", cost: 25 },
          ].map((row) => (
            <li key={row.name} className="flex items-center justify-between gap-4 py-3">
              <p className="text-[15px]"><b className="block text-ink">{row.name}</b><span className="text-sm text-ink-soft">{row.text}</span></p>
              <Amount value={row.cost} coin={32} className="text-[17px] font-bold text-ink" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="historique" className="mt-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="historique" className="font-head text-xl font-bold text-ink">Historique</h2>
        <ul className="mt-3 divide-y divide-line">
          {HISTORY.map((row) => (
            <li key={row.label} className="flex items-center gap-3 py-3.5">
              <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${row.amount > 0 ? "bg-lime/15 text-lime-deep" : "bg-surface text-ink-soft"}`}>
                <row.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="min-w-0 flex-1 text-[15px]">
                <b className="block text-ink">{row.label}</b>
                <span className="text-sm text-ink-soft">{row.detail}</span>
                {row.receipt && <a href="#recu" className="ml-1.5 text-sm font-semibold text-lime-deep underline">Reçu</a>}
              </p>
              <Amount value={Math.abs(row.amount)} sign={row.amount > 0 ? "+" : "−"} className={`font-bold ${row.amount > 0 ? "text-lime-deep" : "text-ink"}`} />
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-start gap-2 text-sm text-ink-soft">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Les AOM s'utilisent seulement sur AOMakity. Ils ne se transfèrent pas et ne se remboursent pas.
        </p>
      </section>

      {confirm && <ConfirmSheet onClose={() => setConfirm(false)} />}
    </div>
  );
}
