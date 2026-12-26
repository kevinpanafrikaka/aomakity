import type { Env, MatchedUser, Tender } from "./types";
import { alreadyNotified, recordNotified } from "./match";
import { sendEmail } from "./channels/email";
import { sendWhatsapp } from "./channels/whatsapp";
import { newTenderMessage, reminderMessage } from "./templates";
import { instantAlertMessage } from "./alert-email";
import { unsubscribeUrl } from "./unsubscribe";

// WhatsApp instantané est une exclusivité Entreprise (voir grille tarifaire) — Pro ne reçoit que l'email.
export async function notifyUser(env: Env, user: MatchedUser, tender: Tender, kind: "new" | "reminder", extraReasons: string[] = []): Promise<void> {
  const legacy = kind === "new" ? newTenderMessage(tender) : reminderMessage(tender);
  const { whatsappText } = legacy;
  let { subject, emailBody } = legacy;
  let headers: Record<string, string> | undefined;
  if (kind === "new") {
    // Nouveau format de l'alerte instantanée (30/09/2026) : carte unique, raison de l'alerte, lien de désabonnement en un clic.
    const appUrl = env.FRONTEND_URL ?? "https://app.aomakity.com";
    const unsub = await unsubscribeUrl(env, appUrl, user.id, "instant");
    const reasons = [
      tender.sector
        ? `Secteur suivi : ${tender.sector} · ${
            tender.region === "National"
              ? "marché national"
              : tender.region === "International"
                ? "marché international"
                : tender.region
                  ? `région ${tender.region}`
                  : "lieu non précisé"
          }`
        : null,
    ].filter((r): r is string => !!r);
    reasons.push(...extraReasons);
    ({ subject, emailBody } = instantAlertMessage({
      firstName: user.first_name?.trim().split(/\s+/)[0] || null,
      appUrl,
      apiUrl: env.API_URL ?? "https://api.aomakity.com",
      unsubscribeUrl: unsub,
      reasons,
      tender: {
        id: tender.id,
        title: tender.display_title || tender.title,
        summary: tender.summary,
        buyer: tender.buyer,
        region: tender.region,
        sector: tender.sector,
        procurement_type: tender.procurement_type ?? null,
        deadline_at: tender.deadline_at,
        has_file: !!tender.has_file,
      },
    }));
    headers = { "List-Unsubscribe": `<${unsub}>` };
  }

  if (!(await alreadyNotified(env, user.id, tender.id, "email", kind))) {
    await sendEmail(env, user.email, subject, emailBody, headers);
    await recordNotified(env, user.id, tender.id, "email", kind);
  }

  if (user.plan === "entreprise" && user.whatsapp_number) {
    if (!(await alreadyNotified(env, user.id, tender.id, "whatsapp", kind))) {
      await sendWhatsapp(env, user.whatsapp_number, whatsappText);
      await recordNotified(env, user.id, tender.id, "whatsapp", kind);
    }
  }
}
