import { companyVerifiedEmail } from "./company-verified-email";
import type { Env, NotificationQueueMessage, UserNotice } from "./types";
import { notifyUser } from "./notify-user";
import { handleNewTender } from "./handle-new-tender";
import { runDigest } from "./digest";
import { runDailyDigest } from "./daily-digest";
import { runFavoriteReminders } from "./favorite-reminders";
import { pushAnnouncements } from "./push";
import { sendTestNotification } from "./send-test";
import { sendVerificationEmail } from "./send-verification";
import { sendPasswordResetEmail } from "./send-password-reset";
import { sendPaymentConfirmationEmail } from "./send-payment-confirmation";
import { aomReceiptEmailMessage, pageClaimEmailMessage, teamInviteEmailMessage, type AomReceipt, type PaymentReceipt, companyCodeEmailMessage } from "./templates";
import { parseJsonBody } from "./parse-json";
import { handleUnsubscribe } from "./unsubscribe";
import { sendEmail } from "./channels/email";

interface SendVerificationRequest {
  email: string;
  code: string;
}

interface SendPasswordResetRequest {
  email: string;
  code: string;
}

interface SendPaymentConfirmationRequest extends PaymentReceipt {
  email: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method !== "POST") {
      return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
    }
    // Désabonnement depuis un email : public, protégé par le jeton signé du lien (voir unsubscribe.ts).
    if (url.pathname === "/unsubscribe") return handleUnsubscribe(env, request);
    // Alerte d'administration (worker monitoring) : secret dédié, envoyée à l'adresse ADMIN_EMAIL uniquement.
    if (url.pathname === "/send-admin-alert") {
      if (!env.ADMIN_ALERT_SECRET || request.headers.get("Authorization") !== `Bearer ${env.ADMIN_ALERT_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<{ subject?: string; text?: string }>(request);
      if (!parsed.ok) return parsed.response;
      if (!env.ADMIN_EMAIL || !parsed.data.subject || !parsed.data.text) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "subject et text requis (ADMIN_EMAIL configuré)" } }, { status: 400 });
      }
      const escaped = parsed.data.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
      await sendEmail(env, env.ADMIN_EMAIL, parsed.data.subject.slice(0, 150), `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${escaped}</div>`);
      return Response.json({ ok: true });
    }
    // Entreprise qui vient d'être vérifiée (30/12/2026, accord de Kevin) : email à ADMIN_EMAIL avec le nom et le domaine.
    // Le code prouve la possession du site, pas que le nom est le bon : c'est une personne qui compare les deux.
    if (url.pathname === "/send-company-verified") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<{ name?: string; domain?: string; email?: string; companyId?: string }>(request);
      if (!parsed.ok) return parsed.response;
      const { name, domain, email, companyId } = parsed.data;
      if (!env.ADMIN_EMAIL || !name || !domain || !email || !companyId) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "name, domain, email et companyId requis (ADMIN_EMAIL configuré)" } }, { status: 400 });
      }
      const message = companyVerifiedEmail(name, domain, email, companyId);
      await sendEmail(env, env.ADMIN_EMAIL, message.subject, message.emailBody);
      return Response.json({ ok: true });
    }
    // Invitation d'équipe (13/10/2026) : appelée par le worker user, authentifiée par le secret interne partagé.
    if (url.pathname === "/send-team-invite") {
      if (request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<{ email?: string; token?: string; adminName?: string; companyName?: string; planLabel?: string; expiresAt?: string }>(request);
      if (!parsed.ok) return parsed.response;
      const { email, token, adminName, companyName, planLabel, expiresAt } = parsed.data;
      if (!email || !token || !/^[0-9a-f]{64}$/.test(token) || !adminName || !planLabel || !expiresAt) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "email, token, adminName, planLabel et expiresAt requis" } }, { status: 400 });
      }
      const link = `${env.FRONTEND_URL ?? "https://app.aomakity.com"}/equipe/invitation?token=${token}`;
      const { subject, emailBody } = teamInviteEmailMessage(adminName.slice(0, 120), (companyName ?? "son entreprise").slice(0, 120), planLabel, link, expiresAt);
      await sendEmail(env, email, subject, emailBody);
      return Response.json({ ok: true });
    }

    // Notification d'équipe à un utilisateur (13/10/2026) : cloche + appareil, et email si demandé. Appelée par le worker user.
    if (url.pathname === "/notify-user") {
      if (!env.INTERNAL_SECRET || request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<UserNotice>(request);
      if (!parsed.ok) return parsed.response;
      const result = await notifyUser(env, parsed.data, crypto.randomUUID());
      if (result === "invalid") return Response.json({ ok: false, error: { code: "bad_request", message: "userId, title et body requis" } }, { status: 400 });
      if (result === "unknown_user") return Response.json({ ok: false, error: { code: "not_found", message: "Utilisateur introuvable" } }, { status: 404 });
      return Response.json({ ok: true });
    }

    // Code de vérification d'une Page entreprise (worker tenders) : secret dédié, envoyé à l'email enregistré chez Telemo.
    if (url.pathname === "/send-page-claim-code") {
      if (!env.PAGE_CLAIM_SECRET || request.headers.get("Authorization") !== `Bearer ${env.PAGE_CLAIM_SECRET}`) {
        return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
      }
      const parsed = await parseJsonBody<{ email?: string; code?: string; companyName?: string }>(request);
      if (!parsed.ok) return parsed.response;
      const { email, code, companyName } = parsed.data;
      if (!email || !code || !/^\d{6}$/.test(code) || !companyName) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "email, code et companyName requis" } }, { status: 400 });
      }
      const { subject, emailBody } = pageClaimEmailMessage(code, companyName.slice(0, 120));
      await sendEmail(env, email, subject, emailBody);
      return Response.json({ ok: true });
    }
    // Garde explicite sur INTERNAL_SECRET (05/10/2026, audit) : sans elle, un secret non posé (undefined)
    // aurait laissé passer l'en-tête littéral "Bearer undefined".
    if (!env.INTERNAL_SECRET || request.headers.get("Authorization") !== `Bearer ${env.INTERNAL_SECRET}`) {
      return Response.json({ ok: false, error: { code: "unauthorized", message: "Non autorisé" } }, { status: 401 });
    }

    // Vérification de l'entreprise (27/12/2026) : code à 6 chiffres envoyé à l'adresse sur le domaine du site.
    if (url.pathname === "/send-company-code") {
      const parsed = await parseJsonBody<{ email?: string; code?: string; companyName?: string }>(request);
      if (!parsed.ok) return parsed.response;
      const { email, code, companyName } = parsed.data;
      if (!email || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || !code || !/^\d{6}$/.test(code) || !companyName) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "email, code et companyName requis" } }, { status: 400 });
      }
      const { subject, emailBody } = companyCodeEmailMessage(code, companyName.slice(0, 160));
      await sendEmail(env, email, subject, emailBody);
      return Response.json({ ok: true });
    }

    if (url.pathname === "/send-verification-email") {
      const parsed = await parseJsonBody<SendVerificationRequest>(request);
      if (!parsed.ok) return parsed.response;
      await sendVerificationEmail(env, parsed.data.email, parsed.data.code);
      return Response.json({ ok: true });
    }

    if (url.pathname === "/send-password-reset-email") {
      const parsed = await parseJsonBody<SendPasswordResetRequest>(request);
      if (!parsed.ok) return parsed.response;
      await sendPasswordResetEmail(env, parsed.data.email, parsed.data.code);
      return Response.json({ ok: true });
    }

    if (url.pathname === "/send-payment-confirmation") {
      const parsed = await parseJsonBody<SendPaymentConfirmationRequest>(request);
      if (!parsed.ok) return parsed.response;
      const { email, ...receipt } = parsed.data;
      if (!email || !receipt.plan || !receipt.amount || !receipt.periodEnd || !receipt.reference) {
        return Response.json({ ok: false, error: { code: "bad_request", message: "Champs du reçu manquants" } }, { status: 400 });
      }
      await sendPaymentConfirmationEmail(env, email, receipt);
      return Response.json({ ok: true });
    }

    // Reçu d'une recharge d'AOM (worker payment, 27/12/2026).
    if (url.pathname === "/send-aom-receipt") {
      const parsed = await parseJsonBody<AomReceipt & { email?: string }>(request);
      if (!parsed.ok) return parsed.response;
      const { email, ...receipt } = parsed.data;
      if (!email || !receipt.receiptNumber || !receipt.pack || !receipt.clientName || typeof receipt.amount !== "number") {
        return Response.json({ ok: false, error: { code: "bad_request", message: "Champs du reçu manquants" } }, { status: 400 });
      }
      const { subject, emailBody } = aomReceiptEmailMessage(receipt, env.FRONTEND_URL ?? "https://app.aomakity.com");
      await sendEmail(env, email, subject, emailBody);
      return Response.json({ ok: true });
    }

    if (url.pathname === "/send-test") {
      const parsed = await parseJsonBody<{ userId?: string }>(request);
      if (!parsed.ok) return parsed.response;
      if (!parsed.data.userId) return Response.json({ ok: false, error: { code: "bad_request", message: "userId manquant" } }, { status: 400 });
      return sendTestNotification(env, parsed.data.userId);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },

  async queue(batch: MessageBatch<NotificationQueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        // Deux sortes de messages : un nouvel AO à signaler, ou un message à une personne (worker issuer).
        if ("notice" in message.body) await notifyUser(env, message.body.notice, message.id);
        else await handleNewTender(env, message.body);
        message.ack();
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "error",
            worker: "notification",
            tenderId: "tenderId" in message.body ? message.body.tenderId : null,
            message: String(err),
          })
        );
        message.retry();
      }
    }
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    // Deux crons distincts (voir wrangler.toml) : "0 7 * * *" = rappel J-2 Entreprise (une
    // fois par jour), "0 * * * *" = rapport quotidien groupé Pro + Entreprise (toutes les
    // heures, filtré par digest_hour côté daily-digest.ts).
    if (event.cron === "0 7 * * *") {
      try {
        await runDigest(env);
      } catch (err) {
        console.log(JSON.stringify({ level: "error", worker: "notification", message: `digest: ${String(err)}` }));
      }
      // Rappel d'échéance des favoris dans la cloche (Pro et Entreprise), même cron du matin.
      try {
        await runFavoriteReminders(env);
      } catch (err) {
        console.log(JSON.stringify({ level: "error", worker: "notification", message: `favorite-reminders: ${String(err)}` }));
      }
      return;
    }

    if (event.cron === "0 * * * *") {
      try {
        const hour = new Date(event.scheduledTime).getUTCHours();
        await runDailyDigest(env, hour);
        await pushAnnouncements(env);
      } catch (err) {
        console.log(JSON.stringify({ level: "error", worker: "notification", message: `daily-digest: ${String(err)}` }));
      }
    }
  },
};
