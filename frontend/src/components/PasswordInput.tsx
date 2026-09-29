import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  helperText?: string;
  autoFocus?: boolean;
  errorId?: string;
}

// Champ mot de passe réutilisable (login, création de compte, réinitialisation) : bouton
// afficher/masquer accessible (aria-pressed, icônes SVG lucide plutôt qu'emoji — voir skill
// ui-ux-pro-max, anti-pattern "emoji as icons") + anneau de focus visible en plus du
// changement de couleur de bordure (contraste insuffisant seul pour les malvoyants).
export default function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  minLength,
  helperText,
  autoFocus,
  errorId,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const helperId = helperText ? `${id}-helper` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          minLength={minLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          className="w-full rounded border border-line px-4 py-2.5 pr-11 text-[15px] text-ink outline-none focus:border-lime focus:ring-2 focus:ring-lime/40"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-soft hover:text-ink"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-ink-soft">
          {helperText}
        </p>
      )}
    </div>
  );
}
