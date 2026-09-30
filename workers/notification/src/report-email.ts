// Rapport quotidien Pro et Entreprise, nouveau format (30/09/2026, maquette validée par Kevin avant branchement).
// Contraintes d'un email : mise en page en tableaux, styles en ligne, aucune image ni police externe (bloquées par beaucoup de
// clients), largeur 600 px qui s'adapte sur téléphone. Couleurs de la marque : vert forêt #16211a, lime #7cb342.

export interface ReportTender {
  id: string;
  title: string; // titre lisible (display_title) si disponible, sinon titre d'origine
  summary: string | null;
  buyer: string | null;
  region: string | null;
  sector: string | null;
  procurement_type: string | null;
  deadline_at: string | null;
  has_file: boolean; // PDF ou images : affiche le bouton PDF
}

export interface ReportInput {
  firstName: string | null;
  appUrl: string; // ex. https://frontend.makony.workers.dev
  apiUrl: string; // ex. https://api-gateway.makony.workers.dev
  tenders: ReportTender[];
  sectors: string[];
  regions: string[];
  plan: "pro" | "entreprise";
  unsubscribeUrl?: string; // lien signé qui coupe le rapport en un clic (voir unsubscribe.ts)
  now?: Date;
}

export const INK = "#1f2a22";
export const SOFT = "#55654f";
export const LINE = "#e7ece3";
export const LIME = "#7cb342";
export const FOREST = "#16211a";
const MAX_ITEMS = 10;
const URGENT_DAYS = 7;

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Valeurs par défaut de certaines sources qui ne sont pas de vrais acheteurs (voir docs/acheteurs.md).
export const NOT_A_BUYER = /^(gouverment ou minist[eè]res|null|anonyme|non pr[ée]cis[ée]?)$/i;

export function daysLeft(deadline: string | null, now: Date): number | null {
  const m = deadline ? /^(\d{4})-(\d{2})-(\d{2})/.exec(deadline) : null;
  if (!m) return null;
  const end = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((end - today) / 86_400_000);
}

export function frDate(deadline: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(deadline);
  if (!m) return "";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : max).replace(/[,;:.\s]+$/, "") + "…";
}

// Résumé coupé à la fin d'un mot, suivi de « … Voir plus » quand il dépasse `max` caractères. « Voir plus » est un lien vers l'avis dans
// AOMakity (un email ne peut pas déplier un texte). Pas de coupure CSS en lignes : elle masquerait le lien sur téléphone.
export function summaryHtml(summary: string, max: number, link: string): string {
  const clean = summary.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return escapeHtml(clean);
  const cut = clean.slice(0, max);
  const at = cut.lastIndexOf(" ");
  const text = (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, "");
  return `${escapeHtml(text)}… <a href="${link}" style="color:${FOREST};font-weight:700;white-space:nowrap;">Voir plus</a>`;
}

export function chip(text: string): string {
  return `<span style="display:inline-block;margin:0 6px 6px 0;padding:3px 10px;background:#f3f6ef;border-radius:12px;font-size:12px;font-weight:600;color:${SOFT};">${escapeHtml(text)}</span>`;
}

function deadlineLine(deadline: string | null, now: Date): string {
  const left = daysLeft(deadline, now);
  if (left === null || !deadline) return `<span style="color:${SOFT};">Sans date limite</span>`;
  const when = left <= 0 ? "ferme aujourd'hui" : left === 1 ? "ferme demain" : `ferme dans ${left} jours`;
  const urgent = left <= 3;
  return `<span style="color:${SOFT};">Date limite : ${escapeHtml(frDate(deadline))}</span> <span style="font-weight:700;color:${urgent ? "#c62828" : INK};">· ${when}</span>`;
}

function card(t: ReportTender, input: ReportInput, now: Date): string {
  const link = `${input.appUrl}/ao/${encodeURIComponent(t.id)}`;
  const pdf = `${input.apiUrl}/api/tenders/${encodeURIComponent(t.id)}/pdf`;
  const buyer = t.buyer && !NOT_A_BUYER.test(t.buyer.trim()) ? t.buyer : null;
  const chips = [t.region, t.sector, t.procurement_type].filter((v): v is string => !!v).map(chip).join("");
  return `<tr><td style="padding:0 24px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid ${LINE};border-radius:10px;">
<tr><td style="padding:16px 18px;">
<a href="${link}" style="font-size:16px;line-height:1.35;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(t.title)}</a>
${buyer ? `<div style="margin:4px 0 0;font-size:13px;color:${SOFT};">Lancé par : <strong>${escapeHtml(buyer)}</strong></div>` : ""}
<div style="margin:10px 0 0;">${chips}</div>
<div style="margin:2px 0 0;font-size:13px;">${deadlineLine(t.deadline_at, now)}</div>
${t.summary ? `<div style="margin:10px 0 0;font-size:14px;line-height:1.5;color:${INK};">${summaryHtml(t.summary, 170, link)}</div>` : ""}
<div style="margin:14px 0 0;">
<a href="${link}" style="display:inline-block;padding:9px 16px;background:${LIME};color:${FOREST};font-size:14px;font-weight:700;text-decoration:none;border-radius:6px;">Voir dans AOMakity</a>
${t.has_file ? `<a href="${pdf}" style="display:inline-block;margin-left:8px;padding:8px 14px;border:1px solid ${LINE};color:${INK};font-size:14px;font-weight:600;text-decoration:none;border-radius:6px;">PDF</a>` : ""}
</div>
</td></tr></table>
</td></tr>`;
}

function sectionTitle(text: string, sub?: string): string {
  return `<tr><td style="padding:8px 24px 10px;">
<div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${SOFT};">${escapeHtml(text)}</div>
${sub ? `<div style="font-size:13px;color:${SOFT};margin-top:2px;">${escapeHtml(sub)}</div>` : ""}
</td></tr>`;
}

export function dailyReportMessage(input: ReportInput): { subject: string; emailBody: string } {
  const now = input.now ?? new Date();
  // Urgents d'abord (échéance dans 7 jours ou moins, du plus proche au plus lointain), puis les autres du plus récent au plus ancien.
  const withLeft = input.tenders.map((t) => ({ t, left: daysLeft(t.deadline_at, now) }));
  const urgent = withLeft.filter((x) => x.left !== null && x.left <= URGENT_DAYS).sort((a, b) => (a.left as number) - (b.left as number));
  const others = withLeft.filter((x) => !(x.left !== null && x.left <= URGENT_DAYS));
  const ordered = [...urgent, ...others];
  const shown = ordered.slice(0, MAX_ITEMS);
  const hidden = ordered.length - shown.length;
  const shownUrgent = shown.filter((x) => urgent.includes(x));
  const shownOthers = shown.filter((x) => !urgent.includes(x));

  const total = input.tenders.length;
  const subject =
    urgent.length > 0
      ? `${total} nouveau${total > 1 ? "x" : ""} appel${total > 1 ? "s" : ""} d'offres, dont ${urgent.length} qui ferme${urgent.length > 1 ? "nt" : ""} cette semaine`
      : `${total} nouveau${total > 1 ? "x" : ""} appel${total > 1 ? "s" : ""} d'offres pour toi`;
  const greeting = input.firstName ? `Bonjour ${escapeHtml(input.firstName)},` : "Bonjour,";
  const dateLabel = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const follows = `${input.sectors.map(escapeHtml).join(", ")} · ${input.regions.map(escapeHtml).join(", ")}`;

  const preheader = `${urgent.length > 0 ? `${urgent.length} à traiter en priorité. ` : ""}${shown[0]?.t.title ?? ""}`;

  const emailBody = `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(shorten(preheader, 110))}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f3ee;font-family:Arial,Helvetica,sans-serif;color:${INK};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:${FOREST};padding:20px 24px;">
<span style="font-family:Georgia,serif;font-size:24px;font-weight:700;color:#ffffff;">AOMakity<span style="color:${LIME};">.</span></span>
<span style="float:right;font-size:13px;color:#b9c7b1;padding-top:8px;">${escapeHtml(dateLabel)}</span>
</td></tr>
<tr><td style="padding:24px 24px 8px;">
<div style="font-size:16px;">${greeting}</div>
<div style="font-size:22px;line-height:1.3;font-weight:700;margin:6px 0 0;font-family:Georgia,serif;">${total} nouveau${total > 1 ? "x" : ""} appel${total > 1 ? "s" : ""} d'offres pour toi</div>
${urgent.length > 0 ? `<div style="margin:8px 0 0;font-size:14px;color:${SOFT};"><strong style="color:#c62828;">${urgent.length}</strong> ferme${urgent.length > 1 ? "nt" : ""} d'ici ${URGENT_DAYS} jours : à regarder en premier.</div>` : ""}
</td></tr>
<tr><td style="height:12px;"></td></tr>
${shownUrgent.length > 0 ? sectionTitle("À traiter en priorité", "Date limite dans 7 jours ou moins") + shownUrgent.map((x) => card(x.t, input, now)).join("\n") : ""}
${shownOthers.length > 0 ? sectionTitle(shownUrgent.length > 0 ? "Nouveaux pour toi" : "Nouveaux appels d'offres") + shownOthers.map((x) => card(x.t, input, now)).join("\n") : ""}
${hidden > 0 ? `<tr><td align="center" style="padding:4px 24px 20px;"><a href="${input.appUrl}/app" style="font-size:14px;font-weight:700;color:${FOREST};">Voir les ${hidden} autre${hidden > 1 ? "s" : ""} dans AOMakity →</a></td></tr>` : ""}
<tr><td style="padding:18px 24px;background:#f7f9f5;border-top:1px solid ${LINE};font-size:12px;line-height:1.6;color:${SOFT};">
Tu reçois ce rapport parce que tu suis : <strong>${follows}</strong>.<br>
<a href="${input.appUrl}/alertes" style="color:${SOFT};">Gérer mes alertes</a> · <a href="${input.unsubscribeUrl ?? `${input.appUrl}/alertes`}" style="color:${SOFT};">Me désabonner du rapport</a> · Forfait ${input.plan === "pro" ? "Pro" : "Entreprise"}
</td></tr>
</table>
</td></tr></table>`;

  return { subject, emailBody };
}
