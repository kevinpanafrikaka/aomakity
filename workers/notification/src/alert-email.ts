// Alerte instantanée Entreprise, nouveau format (30/09/2026, maquette avant branchement). Une seule carte, plus grande que celle
// du rapport quotidien, avec la raison de l'alerte et le temps restant bien visibles. Même charte et mêmes contraintes que
// report-email.ts (tableaux, styles en ligne, aucune image ni police externe).
import { FOREST, INK, LIME, LINE, NOT_A_BUYER, SOFT, chip, daysLeft, escapeHtml, frDate, shorten, summaryHtml, type ReportTender } from "./report-email";

// Résumé presque entier (les résumés font en général 300 à 500 caractères) ; « Voir plus » seulement s'il est coupé.
const SUMMARY_MAX = 700;

export interface AlertInput {
  firstName: string | null;
  appUrl: string;
  apiUrl: string;
  tender: ReportTender;
  // Raisons de l'alerte, une ligne chacune : « Secteur Santé · Conakry », « Tu suis l'acheteur ENABEL »…
  reasons: string[];
  unsubscribeUrl?: string; // lien signé qui coupe les alertes instantanées en un clic
  now?: Date;
}

export function instantAlertMessage(input: AlertInput): { subject: string; emailBody: string } {
  const now = input.now ?? new Date();
  const t = input.tender;
  const left = daysLeft(t.deadline_at, now);
  const link = `${input.appUrl}/ao/${encodeURIComponent(t.id)}`;
  const pdf = `${input.apiUrl}/api/tenders/${encodeURIComponent(t.id)}/pdf`;
  const buyer = t.buyer && !NOT_A_BUYER.test(t.buyer.trim()) ? t.buyer : null;
  const chips = [t.region, t.sector, t.procurement_type].filter((v): v is string => !!v).map(chip).join("");

  const when = left === null ? null : left <= 0 ? "ferme aujourd'hui" : left === 1 ? "ferme demain" : `ferme dans ${left} jours`;
  const urgent = left !== null && left <= 3;
  // « Nouveau : Appel d'offres : Travaux… » se répétait : on retire le type d'avis en tête du titre dans l'objet seulement.
  const subjectTitle = t.title.replace(/^appels?\s+d['’]offres?(?:\s+(?:national|ouvert|restreint))?\s*[:\-–]\s*/i, "");
  const subject = `Nouveau : ${shorten(subjectTitle, 78)}${when ? ` (${when})` : ""}`;

  const deadlineBox =
    left === null || !t.deadline_at
      ? `<div style="padding:14px 16px;background:#f3f6ef;border-radius:8px;font-size:14px;color:${SOFT};">Cet avis n'indique pas de date limite.</div>`
      : `<div style="padding:14px 16px;background:${urgent ? "#fdecea" : "#f0f6e8"};border-radius:8px;">
<div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${urgent ? "#c62828" : SOFT};">Date limite</div>
<div style="margin-top:2px;font-size:18px;font-weight:700;color:${INK};">${escapeHtml(frDate(t.deadline_at))}</div>
<div style="margin-top:2px;font-size:14px;font-weight:700;color:${urgent ? "#c62828" : "#3f6b16"};">${escapeHtml(when ?? "")}</div>
</div>`;

  const reasons =
    input.reasons.length > 0
      ? `<tr><td style="padding:16px 24px;background:#f7f9f5;border-top:1px solid ${LINE};font-size:13px;line-height:1.6;color:${SOFT};">
<strong style="color:${INK};">Pourquoi tu reçois cette alerte</strong><br>${input.reasons.map(escapeHtml).join("<br>")}
</td></tr>`
      : "";

  const greeting = input.firstName ? `Bonjour ${escapeHtml(input.firstName)},` : "Bonjour,";
  const emailBody = `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(shorten(`${buyer ? buyer + " · " : ""}${when ?? "Nouvel appel d'offres"}`, 100))}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f3ee;font-family:Arial,Helvetica,sans-serif;color:${INK};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:${FOREST};padding:20px 24px;">
<span style="font-family:Georgia,serif;font-size:24px;font-weight:700;color:#ffffff;">AOMakity<span style="color:${LIME};">.</span></span>
<span style="float:right;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${LIME};padding-top:9px;">Alerte instantanée</span>
</td></tr>
<tr><td style="padding:24px 24px 4px;">
<div style="font-size:15px;color:${SOFT};">${greeting} un nouvel appel d'offres vient d'être publié.</div>
<div style="margin:14px 0 0;font-size:22px;line-height:1.3;font-weight:700;font-family:Georgia,serif;color:${INK};">${escapeHtml(t.title)}</div>
${buyer ? `<div style="margin:6px 0 0;font-size:14px;color:${SOFT};">Lancé par : <strong style="color:${INK};">${escapeHtml(buyer)}</strong></div>` : ""}
<div style="margin:12px 0 0;">${chips}</div>
</td></tr>
<tr><td style="padding:12px 24px 4px;">${deadlineBox}</td></tr>
${t.summary ? `<tr><td style="padding:14px 24px 4px;font-size:15px;line-height:1.6;color:${INK};">${summaryHtml(t.summary, SUMMARY_MAX, link)}</td></tr>` : ""}
<tr><td style="padding:18px 24px 24px;">
<a href="${link}" style="display:inline-block;padding:13px 24px;background:${LIME};color:${FOREST};font-size:16px;font-weight:700;text-decoration:none;border-radius:6px;">Voir dans AOMakity</a>
${t.has_file ? `<a href="${pdf}" style="display:inline-block;margin-left:8px;padding:12px 20px;border:1px solid ${LINE};color:${INK};font-size:15px;font-weight:600;text-decoration:none;border-radius:6px;">Télécharger le PDF</a>` : ""}
</td></tr>
${reasons}
<tr><td style="padding:14px 24px;background:#f7f9f5;border-top:1px solid ${LINE};font-size:12px;line-height:1.6;color:${SOFT};">
<a href="${input.appUrl}/alertes" style="color:${SOFT};">Gérer mes alertes</a> · <a href="${input.unsubscribeUrl ?? `${input.appUrl}/alertes`}" style="color:${SOFT};">Couper les alertes instantanées</a> · Forfait Entreprise
</td></tr>
</table>
</td></tr></table>`;

  return { subject, emailBody };
}
