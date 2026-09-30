import type { Env } from "../types";

export async function sendEmail(env: Env, to: string, subject: string, html: string, headers?: Record<string, string>): Promise<void> {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "AOMakity", email: env.EMAIL_FROM_ADDRESS },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      ...(headers ? { headers } : {}),
    }),
  });

  if (!response.ok) {
    throw new Error(`Brevo : HTTP ${response.status} — ${await response.text()}`);
  }
}
