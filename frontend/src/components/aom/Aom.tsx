import { Check } from "lucide-react";
import { PACKS, aom, gnf, type Pack } from "../../lib/aom";

// La pièce de Kevin (27/12/2026) : toujours elle, jamais une icône générique.
export function Coin({ size = 20 }: { size?: number }) {
  return <img src="/aom/coin-face.webp" alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0" />;
}

// Montant en AOM (règle de Kevin) : le nombre, puis la pièce, qui remplace le mot « AOM ».
export function Amount({ value, coin = 28, sign = "", className = "" }: { value: number; coin?: number; sign?: string; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap ${className}`}>
      {sign}
      {aom(value)}
      <Coin size={coin} />
      <span className="sr-only">AOM</span>
    </span>
  );
}

// Les 4 packs : le nombre acheté, et les offerts à part sur le badge (sinon « 33 » + « +3 offerts » se lit 36). Avec onSelect : boutons à choix unique ; sinon simple affichage (pages publiques).
export function PackGrid({ dark = false, selected, onSelect }: { dark?: boolean; selected?: Pack; onSelect?: (p: Pack) => void }) {
  return (
    <ul className={`grid grid-cols-2 gap-3 ${dark ? "" : "lg:grid-cols-4"}`}>
      {PACKS.map((p) => {
        const on = !!onSelect && selected === p;
        const body = (
          <>
            {p.bonus > 0 && (
              <span className="absolute -top-2.5 right-3 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-extrabold text-darker">+{p.bonus} offerts</span>
            )}
            {on && (
              <span className="absolute -left-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-lime text-darker">
                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
              </span>
            )}
            <Amount value={p.base} coin={44} className="font-head text-[32px] font-bold leading-none" />
            <span className="mt-2.5 block whitespace-nowrap text-[15px] font-bold">{gnf(p.price)} GNF</span>
          </>
        );
        const cls = `relative flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 px-3 py-5 text-center transition ${
          dark ? "border-white/10 bg-white/[0.04]" : on ? "border-lime bg-lime/10 text-ink" : `border-line bg-white text-ink ${onSelect ? "hover:border-lime" : ""}`
        }`;
        return (
          <li key={p.price}>
            {onSelect ? (
              <button type="button" aria-pressed={on} onClick={() => onSelect(p)} className={`${cls} cursor-pointer`}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Switch({ on, onChange, label, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${on ? "bg-lime" : "bg-ink-soft/40"}`}
    >
      <span className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : ""}`} />
    </button>
  );
}
