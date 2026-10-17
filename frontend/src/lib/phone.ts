// Numéro WhatsApp (14/10/2026) : même règle que workers/user/src/phone.ts, qui revalide côté serveur.
// Enregistré au format « +224622123456 » (Guinée) ou « +33612345678 » (autre pays), sans espace.

export type PhoneMode = "gn" | "other";

export const GN_MOBILE_LENGTH = 9;

/** Chiffres locaux d'un numéro guinéen enregistré (ancien format sans « + » accepté). */
export function guineaLocalDigits(value: string): string {
  const compact = value.replace(/[\s.\-()]/g, "");
  if (compact.startsWith("+224")) return compact.slice(4).replace(/\D/g, "");
  if (/^6\d{8}$/.test(compact)) return compact;
  return "";
}

/** Un numéro enregistré est guinéen s'il est vide, en +224, ou s'il s'agit d'un ancien mobile sans « + ». */
export function phoneModeOf(value: string): PhoneMode {
  const compact = value.replace(/[\s.\-()]/g, "");
  if (!compact || compact.startsWith("+224") || /^6\d{8}$/.test(compact)) return "gn";
  return compact.startsWith("+") ? "other" : "gn";
}

/** 622123456 → « 622 12 34 56 » (groupes 3-2-2-2, lisibles au fil de la frappe). */
export function formatGuinea(digits: string): string {
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean).join(" ");
}

/** Saisie ou collage d'un numéro guinéen → 9 chiffres au plus (retire un « +224 » ou « 00224 » collé). */
export function cleanGuineaInput(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00224")) digits = digits.slice(5);
  else if (digits.startsWith("224") && digits.length > GN_MOBILE_LENGTH) digits = digits.slice(3);
  return digits.slice(0, GN_MOBILE_LENGTH);
}

export function toGuineaValue(digits: string): string {
  return digits ? `+224${digits}` : "";
}

export function toOtherValue(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 15);
  return digits ? `+${digits}` : "";
}

/** Message d'erreur lisible, ou null si le numéro est vide (facultatif) ou valide. */
export function phoneProblem(value: string): string | null {
  const compact = value.replace(/[\s.\-()]/g, "");
  if (!compact) return null;
  if (compact.startsWith("+224") || /^6\d{8}$/.test(compact)) {
    const local = guineaLocalDigits(value);
    if (!local.startsWith("6")) return "Un mobile guinéen commence par 6.";
    if (local.length < GN_MOBILE_LENGTH) {
      const missing = GN_MOBILE_LENGTH - local.length;
      return `Il manque ${missing} chiffre${missing > 1 ? "s" : ""} : un mobile guinéen en compte ${GN_MOBILE_LENGTH}.`;
    }
    return null;
  }
  if (compact.startsWith("+")) {
    const digits = compact.slice(1);
    if (digits.startsWith("0")) return "L'indicatif du pays ne commence pas par 0.";
    if (digits.length < 8) return "Numéro trop court : indicatif du pays puis numéro.";
    return /^\+[1-9]\d{7,14}$/.test(compact) ? null : "Numéro invalide.";
  }
  return "Numéro invalide : en Guinée, un mobile compte 9 chiffres et commence par 6.";
}
