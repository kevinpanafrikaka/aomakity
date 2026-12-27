import { useId, useState } from "react";
import { Check } from "lucide-react";
import {
  cleanGuineaInput,
  formatGuinea,
  guineaLocalDigits,
  phoneModeOf,
  phoneProblem,
  toGuineaValue,
  toOtherValue,
  type PhoneMode,
} from "../lib/phone";

// Drapeau de la Guinée dessiné (rouge, jaune, vert) : pas d'emoji, qui s'affiche mal sur certains appareils.
function GuineaFlag() {
  return (
    <svg width="22" height="15" viewBox="0 0 3 2" aria-hidden="true" className="shrink-0 rounded-[2px]">
      <rect width="1" height="2" fill="#CE1126" />
      <rect x="1" width="1" height="2" fill="#FCD116" />
      <rect x="2" width="1" height="2" fill="#009460" />
    </svg>
  );
}

interface Props {
  /** Numéro enregistré (« +224622123456 », « +33612345678 » ou vide). */
  value: string;
  onChange: (value: string) => void;
  label?: string;
  /** Numéro de paiement Mobile Money : obligatoire et guinéen seulement (exigé par Chariow). */
  payment?: boolean;
}

// Champ numéro WhatsApp : préfixe +224 fixe et 9 chiffres formatés au fil de la frappe pour la Guinée ; un lien
// permet de saisir le numéro d'un autre pays (diaspora). Le message d'erreur n'apparaît qu'après avoir quitté le champ.
export default function PhoneField({ value, onChange, label = "Ton numéro WhatsApp", payment = false }: Props) {
  const id = useId();
  const [mode, setMode] = useState<PhoneMode>(() => (payment ? "gn" : phoneModeOf(value)));
  const [touched, setTouched] = useState(false);

  const problem = phoneProblem(value);
  const showError = touched && problem !== null;
  const valid = value !== "" && problem === null;
  const display = mode === "gn" ? formatGuinea(guineaLocalDigits(value)) : value.replace(/^\+/, "");

  function switchMode() {
    setMode(mode === "gn" ? "other" : "gn");
    setTouched(false);
    onChange("");
  }

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label} {!payment && <span className="font-normal text-ink-soft">(facultatif)</span>}
      </label>
      <div
        className={`mt-1.5 flex w-full items-stretch overflow-hidden rounded-md border bg-white transition-shadow focus-within:ring-4 ${
          showError ? "border-red-300 focus-within:border-red-400 focus-within:ring-red-100" : "border-line focus-within:border-lime focus-within:ring-lime/20"
        }`}
      >
        <span className="flex shrink-0 items-center gap-2 border-r border-line bg-[#F4F6F1] px-3 text-[15px] font-semibold text-ink">
          {mode === "gn" ? (
            <>
              <GuineaFlag />
              +224
            </>
          ) : (
            "+"
          )}
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete={mode === "gn" ? "tel-national" : "tel"}
          value={display}
          onChange={(e) => onChange(mode === "gn" ? toGuineaValue(cleanGuineaInput(e.target.value)) : toOtherValue(e.target.value))}
          onBlur={() => setTouched(true)}
          placeholder={mode === "gn" ? "622 12 34 56" : "33 6 12 34 56 78"}
          aria-invalid={showError}
          aria-describedby={`${id}-hint`}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-[15px] text-ink outline-none placeholder:text-ink-soft/60"
        />
        {valid && <Check className="mr-3 h-4 w-4 shrink-0 self-center text-lime" aria-label="Numéro valide" />}
      </div>
      <p id={`${id}-hint`} role={showError ? "alert" : undefined} className={`mt-1.5 text-xs ${showError ? "text-red-700" : "text-ink-soft"}`}>
        {showError
          ? problem
          : payment
            ? "9 chiffres, commence par 6. Il sert seulement à ce paiement."
            : mode === "gn"
            ? "Pour recevoir tes alertes WhatsApp avec le forfait Nimba (bientôt disponible)."
            : "Indicatif du pays puis numéro, sans le 0 du début. Ex. : 33 pour la France."}
      </p>
      {!payment && (
        <button type="button" onClick={switchMode} className="mt-1 cursor-pointer text-xs font-semibold text-lime-deep underline-offset-2 hover:underline">
          {mode === "gn" ? "Numéro d'un autre pays ?" : "Numéro guinéen ?"}
        </button>
      )}
    </div>
  );
}
