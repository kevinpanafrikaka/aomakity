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

// Boîte de code centrée sur fond --color-line (#e7ece3, déjà utilisé comme bordure dans
// digestEmailMessage) plutôt qu'une nouvelle couleur — cohérent avec les tokens du frontend
// (frontend/src/index.css) sans dépendre d'images/polices externes qu'un client mail pourrait
// bloquer. Note de réassurance ajoutée par cohérence avec passwordResetEmailMessage.
export function verificationEmailMessage(code: string): { subject: string; emailBody: string } {
  const subject = "Ton code de vérification AOMakity";

  const emailBody = `<h2>Bienvenue sur AOMakity</h2>
<p>Utilise ce code pour vérifier ton adresse email et créer ton compte :</p>
<p style="margin:24px 0;padding:18px 24px;background:#e7ece3;border-radius:8px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#1f2a22;">${code}</p>
<p>Ce code expire dans 10 minutes. Si tu n'es pas à l'origine de cette demande, tu peux ignorer cet email : aucun compte ne sera créé sans ce code.</p>`;

  return { subject, emailBody };
}

// Code envoyé à l'email enregistré chez Telemo pour une entreprise : celui qui le saisit prouve qu'il y a accès.
export function pageClaimEmailMessage(code: string, companyName: string): { subject: string; emailBody: string } {
  const subject = "Ton code pour vérifier ta Page sur AOMakity";

  const emailBody = `<h2>Vérifier la Page de ${escapeHtml(companyName)}</h2>
<p>Quelqu'un a demandé à vérifier la Page de <strong>${escapeHtml(companyName)}</strong> sur AOMakity. Cette adresse est celle enregistrée pour l'entreprise sur la plateforme Telemo. Si c'est bien toi, saisis ce code :</p>
<p style="margin:24px 0;padding:18px 24px;background:#e7ece3;border-radius:8px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#1f2a22;">${code}</p>
<p>Ce code expire dans 10 minutes. Si tu n'es pas à l'origine de cette demande, ignore cet email : rien ne sera modifié sans ce code.</p>`;

  return { subject, emailBody };
}

// Vérification d'une organisation émettrice par son email professionnel (26/12/2026).
export function issuerCodeEmailMessage(code: string, orgName: string): { subject: string; emailBody: string } {
  const subject = "Ton code pour vérifier ton organisation sur AOMakity";
  const emailBody = `<h2>Vérifier ${escapeHtml(orgName)}</h2>
<p>Tu as demandé à vérifier l'organisation <strong>${escapeHtml(orgName)}</strong> sur AOMakity avec cette adresse professionnelle. Saisis ce code dans l'application :</p>
<p style="margin:24px 0;padding:18px 24px;background:#e7ece3;border-radius:8px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#1f2a22;">${code}</p>
<p>Ce code expire dans 10 minutes. Si tu n'es pas à l'origine de cette demande, ignore cet email : rien ne sera validé sans ce code.</p>`;
  return { subject, emailBody };
}

// Invitation à rejoindre l'équipe d'un abonné Pro ou Entreprise (13/10/2026). Le lien est personnel : il ne marche
// qu'avec le compte qui porte cette adresse email.
export function teamInviteEmailMessage(
  adminName: string,
  companyName: string,
  planLabel: string,
  link: string,
  expiresAt: string
): { subject: string; emailBody: string } {
  const subject = `${adminName} t'invite à rejoindre son équipe sur AOMakity`;
  const until = new Date(expiresAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  const emailBody = `<h2>Tu es invité(e) à rejoindre une équipe</h2>
<p><strong>${escapeHtml(adminName)}</strong> t'invite à rejoindre l'équipe de <strong>${escapeHtml(companyName)}</strong> sur AOMakity. Tu bénéficieras de son forfait <strong>${escapeHtml(planLabel)}</strong> tant que son abonnement est actif.</p>
<p style="margin:28px 0;"><a href="${link}" style="display:inline-block;padding:14px 28px;background:#7CB342;color:#16211A;font-weight:700;text-decoration:none;border-radius:8px;">Voir l'invitation</a></p>
<p>Connecte-toi (ou crée ton compte) avec <strong>cette adresse email</strong> pour accepter. L'invitation est valable jusqu'au ${until}.</p>
<p style="color:#5b6b60;font-size:13px;">Si tu ne connais pas cette personne, ignore simplement cet email : rien ne change sans ton accord.</p>`;

  return { subject, emailBody };
}

// Email d'information sur l'équipe (retrait, forfait d'équipe perdu...). Texte court, un bouton vers l'espace.
export function teamNoticeEmailMessage(title: string, body: string, link: string): { subject: string; emailBody: string } {
  const emailBody = `<h2>${escapeHtml(title)}</h2>
<p>${escapeHtml(body)}</p>
<p style="margin:28px 0;"><a href="${link}" style="display:inline-block;padding:14px 28px;background:#7CB342;color:#16211A;font-weight:700;text-decoration:none;border-radius:8px;">Ouvrir mon espace</a></p>`;
  return { subject: title, emailBody };
}

export function passwordResetEmailMessage(code: string): { subject: string; emailBody: string } {
  const subject = "Ton code de réinitialisation AOMakity";

  const emailBody = `<h2>Réinitialisation de mot de passe</h2>
<p>Utilise ce code pour choisir un nouveau mot de passe :</p>
<p style="margin:24px 0;padding:18px 24px;background:#e7ece3;border-radius:8px;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:#1f2a22;">${code}</p>
<p>Ce code expire dans 10 minutes. Si tu n'es pas à l'origine de cette demande, tu peux ignorer cet email : ton mot de passe reste inchangé.</p>`;

  return { subject, emailBody };
}

// Rapport quotidien groupé — Pro et Entreprise (voir daily-digest.ts). Plusieurs tenders
// dans un seul email, contrairement à newTenderMessage/reminderMessage qui traitent un
// tender à la fois (alertes instantanées, réservées à Entreprise).
export function digestEmailMessage(tenders: Tender[]): { subject: string; emailBody: string } {
  const subject =
    tenders.length === 1
      ? "Ton rapport quotidien AOMakity : 1 nouvel appel d'offres"
      : `Ton rapport quotidien AOMakity : ${tenders.length} nouveaux appels d'offres`;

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

export interface PaymentReceipt {
  firstName: string | null;
  plan: "pro" | "entreprise";
  period: "monthly" | "annual";
  amount: number;
  periodEnd: string; // ISO
  reference: string; // identifiant de la transaction
  paidAt: string; // ISO
}

// Le prénom vient d'un formulaire libre : on l'échappe avant de l'insérer dans du HTML.
function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Confirmation de paiement et reçu. Aucun lien de connexion (règle du projet pour les emails d'authentification) :
// un seul lien vers l'application. Vert forêt #16211A et lime #7CB342, les couleurs de la marque, en styles inline
// (un client mail ignore les feuilles de style externes).
export function paymentConfirmationEmailMessage(receipt: PaymentReceipt): { subject: string; emailBody: string } {
  const planName = receipt.plan === "pro" ? "Nakry" : "Nimba";
  const periodName = receipt.period === "annual" ? (receipt.plan === "entreprise" ? "semestriel" : "annuel") : "mensuel";
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const amount = `${receipt.amount.toLocaleString("fr-FR")} GNF`;
  const greeting = receipt.firstName ? `Bonjour ${escapeHtml(receipt.firstName)},` : "Bonjour,";
  const ref = escapeHtml(receipt.reference.slice(0, 8).toUpperCase());

  const subject = `Paiement confirmé : forfait ${planName} AOMakity`;

  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid #e7ece3;color:#55654f;">${label}</td><td style="padding:10px 0;border-bottom:1px solid #e7ece3;text-align:right;color:#1f2a22;${strong ? "font-weight:700;" : ""}">${value}</td></tr>`;

  const emailBody = `<div style="max-width:520px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;color:#1f2a22;">
<h2 style="margin:0 0 4px;font-family:Georgia,serif;color:#16211a;">Paiement confirmé</h2>
<p style="margin:0 0 20px;color:#55654f;">${greeting} merci, ton forfait <strong>${planName}</strong> est actif.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:15px;">
${row("Forfait", `${planName} · ${periodName}`)}
${row("Actif jusqu'au", fmtDate(receipt.periodEnd))}
${row("Date du paiement", fmtDate(receipt.paidAt))}
${row("Référence", ref)}
${row("Montant payé", amount, true)}
</table>
<p style="margin:24px 0;"><a href="https://app.aomakity.com/app" style="display:inline-block;padding:13px 26px;background:#7cb342;color:#16211a;font-weight:700;text-decoration:none;border-radius:4px;">Ouvrir AOMakity</a></p>
<p style="margin:0;font-size:13px;color:#55654f;">Ce message sert de reçu de paiement. Garde-le si tu en as besoin pour ta comptabilité. Si tu n'es pas à l'origine de ce paiement, réponds à cet email.</p>
</div>`;

  return { subject, emailBody };
}

// Reçu d'un achat de crédits de l'Espace émetteur (25/12/2026), au nom de l'organisation.
// Titre « Reçu de paiement » et non « Facture » : une facture au sens légal exige l'immatriculation (RCCM, NIF) du vendeur,
// que la société de Kevin n'a pas encore. À renommer « Facture » avec ces mentions une fois la société créée.
export interface CreditReceipt {
  receiptNumber: string;
  paidAt: string; // ISO
  orgName: string;
  orgAddress: string | null;
  orgNif: string | null;
  orgEmail: string | null;
  pack: number;
  credits: number;
  launch: boolean;
  amount: number;
  regularAmount: number;
  balance: number;
  expiresAt: string | null; // « AAAA-MM-JJ HH:MM:SS » UTC
}

export function creditReceiptEmailMessage(r: CreditReceipt, appUrl: string): { subject: string; emailBody: string } {
  const fmtDate = (iso: string) =>
    new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const gnf = (n: number) => `${Math.round(n).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} GNF`;
  const plural = r.credits > 1 ? "s" : "";
  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid #e7ece3;color:#55654f;">${label}</td><td style="padding:10px 0;border-bottom:1px solid #e7ece3;text-align:right;color:#1f2a22;${strong ? "font-weight:700;" : ""}">${value}</td></tr>`;
  const billedTo = [escapeHtml(r.orgName), r.orgAddress ? escapeHtml(r.orgAddress) : null, r.orgNif ? `NIF : ${escapeHtml(r.orgNif)}` : null, r.orgEmail ? escapeHtml(r.orgEmail) : null]
    .filter(Boolean)
    .join("<br>");
  const subject = `Reçu ${r.receiptNumber} : ${r.credits} crédit${plural} AOMakity`;
  const emailBody = `<div style="max-width:560px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;color:#1f2a22;">
<h2 style="margin:0 0 4px;font-family:Georgia,serif;color:#16211a;">Reçu de paiement</h2>
<p style="margin:0 0 20px;color:#55654f;">N° <strong>${escapeHtml(r.receiptNumber)}</strong> · ${fmtDate(r.paidAt)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;margin-bottom:18px;"><tr>
<td style="vertical-align:top;width:50%;padding-right:10px;"><div style="color:#55654f;font-size:12px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">Vendeur</div>AOMakity<br>Conakry, Guinée</td>
<td style="vertical-align:top;width:50%;"><div style="color:#55654f;font-size:12px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px;">Client</div>${billedTo}</td>
</tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:15px;">
${row("Article", `Pack de ${r.credits} crédit${plural} de publication${r.launch ? " (offre de lancement −50&nbsp;%)" : ""}`)}
${r.launch ? row("Prix normal", `<span style="text-decoration:line-through;">${gnf(r.regularAmount)}</span>`) : ""}
${row("Montant payé", gnf(r.amount), true)}
${row("Solde après achat", `${r.balance} crédit${r.balance > 1 ? "s" : ""}`)}
${r.expiresAt ? row("Crédits valables jusqu'au", fmtDate(r.expiresAt)) : ""}
</table>
<p style="margin:16px 0 0;font-size:13px;color:#55654f;">1 crédit = 15 jours de publication d'un appel d'offres. Chaque achat prolonge la validité de tout ton solde d'un an. Les crédits ne sont ni remboursables ni transférables à une autre organisation.</p>
<p style="margin:24px 0;"><a href="${appUrl}/emetteur" style="display:inline-block;padding:13px 26px;background:#7cb342;color:#16211a;font-weight:700;text-decoration:none;border-radius:4px;">Publier un appel d'offres</a></p>
<p style="margin:0;font-size:13px;color:#55654f;">Garde ce reçu pour ta comptabilité. Si tu n'es pas à l'origine de ce paiement, réponds à cet email.</p>
</div>`;
  return { subject, emailBody };
}
