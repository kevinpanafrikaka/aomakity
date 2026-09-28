import type { Tender } from "./types";

export function newTenderMessage(tender: Tender): { subject: string; emailBody: string; whatsappText: string } {
  const deadline = tender.deadline_at ? new Date(tender.deadline_at).toLocaleDateString("fr-FR") : "non précisée";
  const summary = tender.summary ?? "Résumé indisponible.";

  const subject = `Nouvel appel d'offres : ${tender.title}`;

  const emailBody = `<h2>${tender.title}</h2>
<p><strong>Acheteur :</strong> ${tender.buyer ?? "non précisé"}</p>
<p><strong>Région :</strong> ${tender.region ?? "non précisée"} — <strong>Secteur :</strong> ${tender.sector ?? "non précisé"}</p>
<p><strong>Date limite :</strong> ${deadline}</p>
<p>${summary}</p>
${tender.source_url ? `<p><a href="${tender.source_url}">Voir le document source</a></p>` : ""}`;

  const whatsappText = `📢 Nouvel appel d'offres\n\n*${tender.title}*\n${tender.buyer ?? ""}\nRégion : ${tender.region ?? "-"} | Secteur : ${tender.sector ?? "-"}\nDate limite : ${deadline}\n\n${summary}`;

  return { subject, emailBody, whatsappText };
}

export function verificationEmailMessage(verificationUrl: string): { subject: string; emailBody: string } {
  const subject = "Vérifie ton email Makony";

  const emailBody = `<h2>Bienvenue sur Makony</h2>
<p>Clique sur le lien ci-dessous pour vérifier ton adresse email et activer les alertes :</p>
<p><a href="${verificationUrl}">${verificationUrl}</a></p>`;

  return { subject, emailBody };
}

export function passwordResetEmailMessage(resetUrl: string): { subject: string; emailBody: string } {
  const subject = "Réinitialise ton mot de passe Makony";

  const emailBody = `<h2>Réinitialisation de mot de passe</h2>
<p>Clique sur le lien ci-dessous pour choisir un nouveau mot de passe (valable 1 heure) :</p>
<p><a href="${resetUrl}">${resetUrl}</a></p>
<p>Si tu n'es pas à l'origine de cette demande, ignore cet email — ton mot de passe reste inchangé.</p>`;

  return { subject, emailBody };
}

// Rapport quotidien groupé — Pro et Entreprise (voir daily-digest.ts). Plusieurs tenders
// dans un seul email, contrairement à newTenderMessage/reminderMessage qui traitent un
// tender à la fois (alertes instantanées, réservées à Entreprise).
export function digestEmailMessage(tenders: Tender[]): { subject: string; emailBody: string } {
  const subject =
    tenders.length === 1
      ? "Ton rapport quotidien Makony : 1 nouvel appel d'offres"
      : `Ton rapport quotidien Makony : ${tenders.length} nouveaux appels d'offres`;

  const items = tenders
    .map((tender) => {
      const deadline = tender.deadline_at ? new Date(tender.deadline_at).toLocaleDateString("fr-FR") : "non précisée";
      return `<div style="margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid #e7ece3;">
<h3 style="margin:0 0 8px;">${tender.title}</h3>
<p style="margin:0 0 4px;"><strong>Acheteur :</strong> ${tender.buyer ?? "non précisé"}</p>
<p style="margin:0 0 4px;"><strong>Région :</strong> ${tender.region ?? "non précisée"} — <strong>Secteur :</strong> ${tender.sector ?? "non précisé"}</p>
<p style="margin:0 0 4px;"><strong>Date limite :</strong> ${deadline}</p>
<p style="margin:0 0 8px;">${tender.summary ?? "Résumé indisponible."}</p>
${tender.source_url ? `<p style="margin:0;"><a href="${tender.source_url}">Voir le document source</a></p>` : ""}
</div>`;
    })
    .join("\n");

  const emailBody = `<h2>Ton rapport quotidien</h2>
<p>${tenders.length} appel${tenders.length > 1 ? "s" : ""} d'offres correspondant à tes secteurs et régions suivis :</p>
${items}`;

  return { subject, emailBody };
}

export function reminderMessage(tender: Tender): { subject: string; emailBody: string; whatsappText: string } {
  const deadline = tender.deadline_at ? new Date(tender.deadline_at).toLocaleDateString("fr-FR") : "non précisée";

  const subject = `Rappel : deadline dans 2 jours — ${tender.title}`;

  const emailBody = `<h2>Rappel : deadline dans 2 jours</h2>
<p><strong>${tender.title}</strong></p>
<p><strong>Acheteur :</strong> ${tender.buyer ?? "non précisé"}</p>
<p><strong>Date limite :</strong> ${deadline}</p>
${tender.source_url ? `<p><a href="${tender.source_url}">Voir le document source</a></p>` : ""}`;

  const whatsappText = `⏰ Rappel : deadline dans 2 jours\n\n*${tender.title}*\n${tender.buyer ?? ""}\nDate limite : ${deadline}`;

  return { subject, emailBody, whatsappText };
}
