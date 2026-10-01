// WordPress (et donc l'API JSON de WPFD) renvoie post_title/description avec des
// entités HTML encodées (ex: &#039; pour une apostrophe) — pas de DOM disponible dans un
// Worker pour s'appuyer sur textarea.innerHTML, donc décodage manuel des cas courants.
const NAMED_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#039;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
  // Guillemets/tirets "typographiques" WordPress (rencontrés sur 224 Business, absents
  // des flux ARMP jusque-là) — ajoutés le 24/09/2026 après un titre resté non décodé.
  "&rsquo;": "’",
  "&lsquo;": "‘",
  "&rdquo;": "”",
  "&ldquo;": "“",
  "&mdash;": "—",
  "&ndash;": "–",
  "&hellip;": "…",
  // Entités nommées françaises et usuelles (ajoutées le 01/10/2026 : les avis de la Banque mondiale en contiennent partout, ex. &eacute;).
  "&eacute;": "é",
  "&egrave;": "è",
  "&ecirc;": "ê",
  "&euml;": "ë",
  "&Eacute;": "É",
  "&Egrave;": "È",
  "&Ecirc;": "Ê",
  "&Euml;": "Ë",
  "&agrave;": "à",
  "&aacute;": "á",
  "&acirc;": "â",
  "&auml;": "ä",
  "&atilde;": "ã",
  "&aring;": "å",
  "&Agrave;": "À",
  "&Aacute;": "Á",
  "&Acirc;": "Â",
  "&Auml;": "Ä",
  "&ccedil;": "ç",
  "&Ccedil;": "Ç",
  "&icirc;": "î",
  "&iuml;": "ï",
  "&iacute;": "í",
  "&igrave;": "ì",
  "&Icirc;": "Î",
  "&Iuml;": "Ï",
  "&ocirc;": "ô",
  "&ouml;": "ö",
  "&oacute;": "ó",
  "&ograve;": "ò",
  "&otilde;": "õ",
  "&Ocirc;": "Ô",
  "&Ouml;": "Ö",
  "&ugrave;": "ù",
  "&uacute;": "ú",
  "&ucirc;": "û",
  "&uuml;": "ü",
  "&Ugrave;": "Ù",
  "&Ucirc;": "Û",
  "&Uuml;": "Ü",
  "&yuml;": "ÿ",
  "&ntilde;": "ñ",
  "&Ntilde;": "Ñ",
  "&oelig;": "œ",
  "&OElig;": "Œ",
  "&szlig;": "ß",
  "&deg;": "°",
  "&ordm;": "º",
  "&ordf;": "ª",
  "&laquo;": "«",
  "&raquo;": "»",
  "&euro;": "€",
  "&pound;": "£",
  "&copy;": "©",
  "&reg;": "®",
  "&sect;": "§",
  "&middot;": "·",
  "&bull;": "•",
  "&times;": "×",
  "&divide;": "÷",
  "&plusmn;": "±",
  "&frac12;": "½",
  "&frac14;": "¼",
  "&sup2;": "²",
  "&sup3;": "³",
  "&micro;": "µ",
  "&para;": "¶",
  "&eth;": "ð",
  "&thorn;": "þ",
  "&trade;": "™",
  "&shy;": "",
  "&acute;": "´",
  "&thinsp;": " ",
  "&loz;": "◊",
};

const NAMED_ENTITY_PATTERN = new RegExp(Object.keys(NAMED_ENTITIES).join("|"), "g");

function decodeOnce(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(NAMED_ENTITY_PATTERN, (entity) => NAMED_ENTITIES[entity] ?? entity);
}

// Certaines sources encodent deux fois (« D&amp;#039;ENFANTS » sur 224 Business, vu le 30/09/2026) : &amp; est décodé en dernier,
// ce qui laissait « D&#039;ENFANTS ». On répète jusqu'à stabilité (3 passes au plus).
export function decodeHtmlEntities(text: string): string {
  let current = text;
  for (let pass = 0; pass < 3; pass++) {
    const next = decodeOnce(current);
    if (next === current) break;
    current = next;
  }
  return current;
}
