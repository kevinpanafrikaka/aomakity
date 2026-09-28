import type { Env } from "./types";
import { sendEmail } from "./channels/email";
import { passwordResetEmailMessage } from "./templates";

export async function sendPasswordResetEmail(env: Env, to: string, resetUrl: string): Promise<void> {
  const { subject, emailBody } = passwordResetEmailMessage(resetUrl);
  await sendEmail(env, to, subject, emailBody);
}
