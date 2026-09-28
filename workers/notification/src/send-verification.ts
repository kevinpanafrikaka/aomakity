import type { Env } from "./types";
import { sendEmail } from "./channels/email";
import { verificationEmailMessage } from "./templates";

export async function sendVerificationEmail(env: Env, to: string, code: string): Promise<void> {
  const { subject, emailBody } = verificationEmailMessage(code);
  await sendEmail(env, to, subject, emailBody);
}
