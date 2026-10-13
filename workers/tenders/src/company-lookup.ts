import type { Env } from "./types";

// Rapprochement du formulaire entreprise (13/10/2026, décision de Kevin) : quand quelqu'un tape le nom, le RCCM ou le
// NIF de son entreprise, on lui propose les entreprises connues de l'annuaire Telemo (company_registry) pour éviter
// les fautes et préremplir. Réservé aux comptes connectés. JAMAIS l'email ni le téléphone : l'email Telemo est le
// secret que la personne doit connaître pour faire vérifier sa Page.

// Forme juridique Telemo (texte) -> valeur du champ « statut » du formulaire (workers/user/src/profile-options.ts).
const LEGAL_FORMS: Array<[RegExp, string]> = [
  [/responsabilit[ée] limit[ée]e unipersonnelle/i, "sarlu"],
  [/responsabilit[ée] limit[ée]e/i, "sarl"],
  [/action simplifi[ée]e unipersonnelle/i, "sasu"],
  [/action simplifi[ée]e/i, "sas"],
  [/anonyme unipersonnelle/i, "sau"],
  [/anonyme/i, "sa"],
  [/entreprise individuelle/i, "individuelle"],
  [/entreprenant/i, "entreprenant"],
  [/nom collectif/i, "snc"],
  [/commandite/i, "scs"],
  [/int[ée]r[êe]t [ée]conomique/i, "gie"],
  [/succursale/i, "succursale"],
];

function legalFormKey(text: string | null): string | null {
  if (!text) return null;
  for (const [re, key] of LEGAL_FORMS) if (re.test(text)) return key;
  return "autre";
}

// Même clé que collector/src/sources/telemo-directory.ts : « RCCM/GN.TCC.2022.B.09384 » = « GN.TCC.2022.B.09384 ».
function regKey(value: string): string {
  return value.toUpperCase().replace(/^RCCM[\s/:-]*/, "").replace(/[^A-Z0-9]/g, "");
}

interface Row {
  id: string;
  has_email: number;
  claimed: number;
  name: string;
  reg_number: string;
  reg_key: string;
  nif: string | null;
  legal_form: string | null;
  city: string | null;
  website: string | null;
}

export async function lookupCompanies(env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 3) return Response.json({ ok: true, companies: [] });

  const key = regKey(q);
  const like = `%${q.replace(/[\\%_]/g, "")}%`;
  const { results } = await env.DB.prepare(
    `SELECT r.id, (r.email IS NOT NULL AND r.email <> '') AS has_email,
            COALESCE((SELECT f.claimed_by IS NOT NULL FROM firms f WHERE f.id = r.firm_id), 0) AS claimed,
            r.name, r.reg_number, r.reg_key, r.nif, r.legal_form, r.city, r.website
     FROM company_registry r
     WHERE r.source = 'telemo' AND (r.name LIKE ? OR (length(?) >= 6 AND (r.reg_key = ? OR r.nif = ?)))
     ORDER BY (r.reg_key = ? OR r.nif = ?) DESC, length(r.name) LIMIT 5`
  )
    .bind(like, key, key, key, key, key)
    .all<Row>();

  return Response.json({
    ok: true,
    companies: results.map((r) => ({
      id: r.id,
      canEmail: r.has_email === 1,
      claimed: r.claimed === 1,
      name: r.name,
      regNumber: r.reg_number,
      nif: r.nif,
      orgType: legalFormKey(r.legal_form),
      city: r.city,
      website: r.website,
      exact: key.length >= 6 && (r.reg_key === key || r.nif === key),
    })),
  });
}
