import { useState } from "react";
import { Check } from "lucide-react";

// Maquette « points AOM » (27/12/2026). Règles décidées par Kevin : 1 AOM = 10 000 GNF, demi-points acceptés,
// 4 packs vendus sur Chariow. Rien n'est branché au paiement ici.
export interface Pack { base: number; bonus: number; total: number; price: number }
const pack = (base: number, bonus: number, price: number): Pack => ({ base, bonus, total: base + bonus, price });
export const PACKS: Pack[] = [
  pack(6, 0, 60_000),
  pack(15, 0, 150_000),
  pack(30, 3, 300_000),
  pack(100, 10, 990_000),
];

export const gnf = (value: number) => value.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
export const aom = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

// Recharge la moins chère qui donne au moins `need` AOM (programmation dynamique) ; à prix égal, le moins de packs.
export function cheapest(need: number): Pack[] {
  const best: Pack[][] = [[]];
  const cost = (list: Pack[]) => list.reduce((sum, p) => sum + p.price, 0);
  for (let n = 1; n <= need; n++) {
    best[n] = PACKS.map((p) => [...best[Math.max(0, n - p.total)], p]).reduce((a, b) => (cost(b) < cost(a) || (cost(b) === cost(a) && b.length < a.length) ? b : a));
  }
  return best[Math.max(0, Math.ceil(need))];
}

export function Coin({ size = 20 }: { size?: number }) {
  return <img src="/aom/coin-face.webp" alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0" />;
}

// Montant en AOM (demande de Kevin du 27/12/2026) : le nombre, puis le vrai jeton, qui remplace le mot « AOM ».
export function Amount({ value, coin = 28, sign = "", className = "" }: { value: number; coin?: number; sign?: string; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap ${className}`}>
      {sign}{aom(value)}
      <Coin size={coin} />
      <span className="sr-only">AOM</span>
    </span>
  );
}

export function PackGrid({ dark = false, selectable = false, onSelect }: { dark?: boolean; selectable?: boolean; onSelect?: (p: Pack) => void }) {
  const [picked, setPicked] = useState(1);
  return (
    <ul className={`grid grid-cols-2 gap-3 ${dark ? "" : "lg:grid-cols-4"}`}>
      {PACKS.map((p, i) => {
        const on = selectable && picked === i;
        const body = (
          <>
            {p.bonus > 0 && (
              <span className="absolute -top-2.5 right-3 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-darker">+{p.bonus} offerts</span>
            )}
            {selectable && on && (
              <span className="absolute -left-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-lime text-darker">
                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
            )}
            <Amount value={p.total} coin={44} className="font-head text-[32px] font-bold leading-none" />
            <span className="mt-2.5 block whitespace-nowrap text-[15px] font-bold">{gnf(p.price)} GNF</span>
          </>
        );
        const cls = `relative flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 px-3 py-5 text-center transition ${
          dark ? (on ? "border-lime-2 bg-white/[0.09]" : "border-white/10 bg-white/[0.04]") : on ? "border-lime bg-lime/10 text-ink" : "border-line bg-white text-ink hover:border-lime"
        }`;
        return (
          <li key={p.price}>
            {selectable ? (
              <button type="button" aria-pressed={on} onClick={() => { setPicked(i); onSelect?.(p); }} className={`${cls} cursor-pointer`}>{body}</button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
