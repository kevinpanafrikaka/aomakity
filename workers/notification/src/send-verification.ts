import type { Env } from "./types";
import { sendEmail } from "./channels/email";
import { verificationEmailMessage } from "./templates";

export async function sendVerificationEmail(env: Env, to: string, verificationUrl: string): Promise<void> {
  const { subject, emailBody } = verificationEmailMessage(verificationUrl);
  await sendEmail(env, to, subject, emailBody);
}
