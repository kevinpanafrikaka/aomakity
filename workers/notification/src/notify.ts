import type { Env, MatchedUser, Tender } from "./types";
import { alreadyNotified, recordNotified } from "./match";
import { sendEmail } from "./channels/email";
import { sendWhatsapp } from "./channels/whatsapp";
import { newTenderMessage, reminderMessage } from "./templates";

// WhatsApp instantané est une exclusivité Entreprise (voir grille tarifaire) — Pro ne reçoit que l'email.
export async function notifyUser(env: Env, user: MatchedUser, tender: Tender, kind: "new" | "reminder"): Promise<void> {
  const { subject, emailBody, whatsappText } = kind === "new" ? newTenderMessage(tender) : reminderMessage(tender);

  if (!(await alreadyNotified(env, user.id, tender.id, "email", kind))) {
    await sendEmail(env, user.email, subject, emailBody);
    await recordNotified(env, user.id, tender.id, "email", kind);
  }

  if (user.plan === "entreprise" && user.whatsapp_number) {
    if (!(await alreadyNotified(env, user.id, tender.id, "whatsapp", kind))) {
      await sendWhatsapp(env, user.whatsapp_number, whatsappText);
      await recordNotified(env, user.id, tender.id, "whatsapp", kind);
    }
  }
}
