import { fail, log, move, UNITS } from "./aom";
import type { AuthedUser, Env } from "./types";

// 20 AOM offerts au lancement (décisions de Kevin du 27/12/2026). Remplace le mois Nimba offert et le −50 % des émetteurs.
//   - compte créé pendant la période (vars AOM_GIFT_START / AOM_GIFT_END, dates incluses, heure de Conakry = UTC) ;
//   - entreprise vérifiée (site web + code reçu sur une adresse du même domaine) ;
//   - une seule fois par organisation : company_id ET domaine uniques dans aom_gifts.
// Ces AOM sont comme les autres : même validité, même ordre de dépense.

export const GIFT_AOM = 20;

type GiftStatus = "not_open" | "closed" | "account_too_old" | "needs_verification" | "eligible" | "used" | "received";

interface CompanyInfo {
  createdAt: string | null; // création du compte, « AAAA-MM-JJ HH:MM:SS » (UTC)
  companyId: string | null;
  verified: boolean;
  domainKey: string | null;
}

function windowOf(env: Env): { start: number; end: number } | null {
  const start = Date.parse(`${env.AOM_GIFT_START ?? ""}T00:00:00Z`);
  const end = Date.parse(`${env.AOM_GIFT_END ?? ""}T23:59:59.999Z`);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? { start, end } : null;
}

async function evaluate(env: Env, userId: string, now: number): Promise<{ status: GiftStatus; info?: CompanyInfo }> {
  const mine = await env.DB.prepare(`SELECT 1 FROM aom_gifts WHERE user_id = ?`).bind(userId).first();
  if (mine) return { status: "received" };
  const window = windowOf(env);
  if (!window || now < window.start) return { status: "not_open" };

  const res = await env.USER.fetch(`https://internal/internal/company-status?userId=${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${env.INTERNAL_SECRET}` },
  });
  if (!res.ok) throw new Error(`user /internal/company-status : HTTP ${res.status}`);
  const info = await res.json<CompanyInfo>();
  const created = info.createdAt ? Date.parse(`${info.createdAt.replace(" ", "T").replace(/Z$/, "")}Z`) : NaN;
  if (!(created >= window.start)) return { status: "account_too_old" };
  // Un compte créé après la période n'y a pas droit ; un compte créé pendant peut finir sa vérification après.
  if (created > window.end) return { status: "closed" };
  if (!info.verified || !info.companyId || !info.domainKey) return { status: "needs_verification" };
  const taken = await env.DB.prepare(`SELECT 1 FROM aom_gifts WHERE company_id = ? OR domain_key = ?`).bind(info.companyId, info.domainKey).first();
  return { status: taken ? "used" : "eligible", info };
}

function view(env: Env, status: GiftStatus) {
  return { ok: true, status, aom: GIFT_AOM, startsOn: env.AOM_GIFT_START ?? null, endsOn: env.AOM_GIFT_END ?? null };
}

export async function getGift(env: Env, auth: AuthedUser): Promise<Response> {
  return Response.json(view(env, (await evaluate(env, auth.userId, Date.now())).status));
}

const MESSAGES: Record<GiftStatus, string> = {
  not_open: "L'offre de lancement n'a pas encore commencé.",
  closed: "L'offre de lancement est terminée.",
  account_too_old: "L'offre est réservée aux comptes créés pendant la période de lancement.",
  needs_verification: "Vérifie ton entreprise pour recevoir les AOM offerts.",
  eligible: "",
  used: "Ton entreprise a déjà reçu les AOM offerts.",
  received: "",
};

// POST /aom/gift : verse les AOM si le compte y a droit. Le cadeau et le versement partent dans la même transaction : deux
// onglets, ou deux comptes de la même entreprise, ne peuvent pas le recevoir deux fois.
export async function claimGift(env: Env, auth: AuthedUser): Promise<Response> {
  const { status, info } = await evaluate(env, auth.userId, Date.now());
  if (status === "received") return Response.json(view(env, "received"));
  if (status !== "eligible" || !info) return fail(409, status, MESSAGES[status], { status });
  const units = GIFT_AOM * UNITS;
  const outcome = await move(
    env,
    { userId: auth.userId, delta: units, reason: "gift", ref: info.companyId as string, label: "AOM offerts au lancement" },
    [
      env.DB.prepare(`INSERT INTO aom_gifts (company_id, domain_key, user_id, units) VALUES (?, ?, ?, ?)`).bind(
        info.companyId,
        info.domainKey,
        auth.userId,
        units
      ),
    ]
  );
  if (outcome === "already") {
    const again = await evaluate(env, auth.userId, Date.now());
    return again.status === "received" ? Response.json(view(env, "received")) : fail(409, "used", MESSAGES.used, { status: "used" });
  }
  log("info", "AOM offerts versés", { userId: auth.userId, companyId: info.companyId });
  return Response.json(view(env, "received"));
}
