import type { Env, LoginRequest, RegisterRequest } from "./types";
import type { GoogleAuthRequest } from "./google-auth";
import type { ForgotPasswordRequest } from "./forgot-password";
import type { ResetPasswordRequest } from "./reset-password";
import type { CheckEmailRequest } from "./check-email";
import { register } from "./register";
import { login } from "./login";
import { googleAuth } from "./google-auth";
import { checkEmail } from "./check-email";
import { logout } from "./logout";
import { refresh } from "./refresh";
import { verifyEmail } from "./verify-email";
import { resendVerification } from "./resend-verification";
import { forgotPassword } from "./forgot-password";
import { resetPasswordForm, resetPassword } from "./reset-password";
import { parseJsonBody } from "./parse-json";
import { checkRateLimit, clientIp, tooManyRequests } from "./rate-limit";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const ip = clientIp(request);

    // Routes publiques non authentifiées seulement — login/register/google/forgot-password
    // sont les cibles évidentes d'un abus automatisé (brute force, bombing d'email, création
    // de comptes en masse). Fenêtre fixe par IP, voir rate-limit.ts. Pour login et
    // forgot-password, l'IP seule punirait à tort plusieurs utilisateurs partageant la même
    // IP opérateur (CGNAT, courant sur mobile en Guinée) si l'un d'eux abuse — combiné avec
    // une limite par email/compte ciblé, plus précise, ajoutée le 26/09/2026.
    if (request.method === "POST" && url.pathname === "/check-email") {
      if (!(await checkRateLimit(env, `check-email:ip:${ip}`, 20, 900))) return tooManyRequests();
      const parsed = await parseJsonBody<CheckEmailRequest>(request);
      if (!parsed.ok) return parsed.response;
      return checkEmail(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/register") {
      if (!(await checkRateLimit(env, `register:ip:${ip}`, 5, 3600))) return tooManyRequests();
      const parsed = await parseJsonBody<RegisterRequest>(request);
      if (!parsed.ok) return parsed.response;
      return register(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/login") {
      const parsed = await parseJsonBody<LoginRequest>(request);
      if (!parsed.ok) return parsed.response;
      if (!(await checkRateLimit(env, `login:ip:${ip}`, 10, 900))) return tooManyRequests();
      if (!(await checkRateLimit(env, `login:email:${parsed.data.email}`, 5, 900))) return tooManyRequests();
      return login(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/google") {
      if (!(await checkRateLimit(env, `google:ip:${ip}`, 20, 900))) return tooManyRequests();
      const parsed = await parseJsonBody<GoogleAuthRequest>(request);
      if (!parsed.ok) return parsed.response;
      return googleAuth(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/logout") {
      return logout(env, request);
    }

    if (request.method === "POST" && url.pathname === "/refresh") {
      return refresh(env, request);
    }

    if (request.method === "GET" && url.pathname === "/verify-email") {
      return verifyEmail(env, url.searchParams.get("token"));
    }

    if (request.method === "POST" && url.pathname === "/resend-verification") {
      return resendVerification(env, request);
    }

    if (request.method === "POST" && url.pathname === "/forgot-password") {
      const parsed = await parseJsonBody<ForgotPasswordRequest>(request);
      if (!parsed.ok) return parsed.response;
      if (!(await checkRateLimit(env, `forgot-password:ip:${ip}`, 3, 3600))) return tooManyRequests();
      if (!(await checkRateLimit(env, `forgot-password:email:${parsed.data.email}`, 3, 3600))) return tooManyRequests();
      return forgotPassword(env, parsed.data);
    }

    // GET sert le formulaire (lien cliqué depuis l'email), POST le traite — voir
    // reset-password.ts pour le détail (pas encore de frontend, formulaire minimal servi
    // directement ici, remplaçable par un lien frontend plus tard sans toucher au POST).
    if (request.method === "GET" && url.pathname === "/reset-password") {
      return resetPasswordForm(url.searchParams.get("token"));
    }

    if (request.method === "POST" && url.pathname === "/reset-password") {
      if (!(await checkRateLimit(env, `reset-password:ip:${ip}`, 10, 3600))) return tooManyRequests();
      const parsed = await parseJsonBody<ResetPasswordRequest>(request);
      if (!parsed.ok) return parsed.response;
      return resetPassword(env, parsed.data);
    }

    return Response.json({ ok: false, error: { code: "not_found", message: "Route inconnue" } }, { status: 404 });
  },
};
