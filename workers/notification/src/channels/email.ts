import type { Env } from "../types";

// Envoi par Cloudflare Email Service (domaine aomakity.com), Brevo en secours si Cloudflare refuse :
// domaine pas encore activé, quota quotidien atteint, panne.
export async function sendEmail(env: Env, to: string, subject: string, html: string, headers?: Record<string, string>): Promise<void> {
  if (env.EMAIL && env.EMAIL_FROM) {
    try {
      await env.EMAIL.send({
        from: { name: "AOMakity", email: env.EMAIL_FROM },
        ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}),
        to,
        subject,
        html,
        ...(headers ? { headers } : {}),
      });
      return;
    } catch (err) {
      const code = (err as { code?: string }).code ?? "inconnu";
      // Adresse morte ou qui a signalé un de nos emails comme indésirable : on n'insiste pas par un autre chemin.
      if (code === "E_RECIPIENT_SUPPRESSED") {
        console.warn(JSON.stringify({ level: "warn", message: "Email non envoyé : adresse bloquée chez Cloudflare", code }));
        return;
      }
      console.warn(JSON.stringify({ level: "warn", message: "Cloudflare a refusé l'email, envoi par Brevo", code }));
    }
  }
  await sendWithBrevo(env, to, subject, html, headers);
}

async function sendWithBrevo(env: Env, to: string, subject: string, html: string, headers?: Record<string, string>): Promise<void> {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "AOMakity", email: env.EMAIL_FROM_ADDRESS },
      ...(env.EMAIL_REPLY_TO ? { replyTo: { email: env.EMAIL_REPLY_TO } } : {}),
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
