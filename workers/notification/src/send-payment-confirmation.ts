import type { Env } from "./types";
import { sendEmail } from "./channels/email";
import { paymentConfirmationEmailMessage, type PaymentReceipt } from "./templates";

export async function sendPaymentConfirmationEmail(env: Env, to: string, receipt: PaymentReceipt): Promise<void> {
  const { subject, emailBody } = paymentConfirmationEmailMessage(receipt);
  await sendEmail(env, to, subject, emailBody);
}
