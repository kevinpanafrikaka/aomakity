import type { Env } from "./types";
import { hashPassword } from "./password";
import { hashToken } from "./tokens";

// Pas encore de frontend — sert un formulaire minimal directement depuis le worker, comme
// verify-email.ts. À remplacer par un lien vers le frontend une fois qu'il existe (le
// endpoint POST ci-dessous restera identique, réutilisable tel quel).
export function resetPasswordForm(token: string | null): Response {
  if (!token) {
    return new Response("<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Lien invalide</title></head><body><h1>Lien invalide</h1><p>Ce lien de réinitialisation est invalide.</p></body></html>", {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Nouveau mot de passe</title></head><body>
<h1>Choisis un nouveau mot de passe</h1>
<form id="f">
  <input type="password" id="password" placeholder="Nouveau mot de passe" minlength="8" required><br>
  <button type="submit">Valider</button>
</form>
<p id="msg"></p>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = document.getElementById('password').value;
  const res = await fetch('/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: ${JSON.stringify(token)}, newPassword: password }),
  });
  const data = await res.json();
  document.getElementById('msg').textContent = data.ok
    ? 'Mot de passe changé. Tu peux fermer cette page et te reconnecter.'
    : (data.error && data.error.message) || 'Une erreur est survenue.';
});
</script>
</body></html>`;

  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export async function resetPassword(env: Env, body: ResetPasswordRequest): Promise<Response> {
  if (!body.token || !body.newPassword || body.newPassword.length < 8) {
    return Response.json(
      { ok: false, error: { code: "invalid_request", message: "Mot de passe trop court (8 caractères minimum)" } },
      { status: 400 }
    );
  }

  const tokenHash = await hashToken(body.token);
  const user = await env.DB.prepare(
    `SELECT id FROM users WHERE password_reset_token_hash = ? AND password_reset_expires_at > datetime('now')`
  )
    .bind(tokenHash)
    .first<{ id: string }>();

  if (!user) {
    return Response.json(
      { ok: false, error: { code: "invalid_token", message: "Lien invalide ou expiré" } },
      { status: 401 }
    );
  }

  const passwordHash = await hashPassword(body.newPassword);

  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET password_hash = ?, password_reset_token_hash = NULL, password_reset_expires_at = NULL WHERE id = ?`
    ).bind(passwordHash, user.id),
    // Un mot de passe compromis (c'est le scénario même de cette route) doit invalider
    // toute session déjà ouverte ailleurs, pas seulement empêcher de futures connexions.
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
  ]);

  return Response.json({ ok: true });
}
