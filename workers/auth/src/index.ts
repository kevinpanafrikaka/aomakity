import type { Env, LoginRequest, RegisterRequest } from "./types";
import type { SendSignupCodeRequest, VerifySignupCodeRequest } from "./signup";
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
import { sessionStatus } from "./session";
import { sendSignupCode, verifySignupCode } from "./signup";
import { forgotPassword } from "./forgot-password";
import { resetPassword } from "./reset-password";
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
    // une limite par email/compte ciblé, plus précise, ajoutée le 26/09/2026. Inscription : plafonds par IP relevés le
    // 27/12/2026 avant le lancement (5 comptes par heure bloquaient les abonnés d'un même opérateur mobile).
    if (request.method === "POST" && url.pathname === "/check-email") {
      if (!(await checkRateLimit(env, `check-email:ip:${ip}`, 40, 900))) return tooManyRequests();
      const parsed = await parseJsonBody<CheckEmailRequest>(request);
      if (!parsed.ok) return parsed.response;
      return checkEmail(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/register") {
      if (!(await checkRateLimit(env, `register:ip:${ip}`, 30, 3600))) return tooManyRequests();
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

    if (request.method === "GET" && url.pathname === "/session") {
      return sessionStatus(env, request);
    }

    if (request.method === "POST" && url.pathname === "/refresh") {
      return refresh(env, request);
    }

    // Inscription : l'email est vérifié par code AVANT la création du compte (voir signup.ts).
    // send-code déclenche un vrai envoi d'email : limité par IP et par adresse ciblée (une IP
    // partagée en CGNAT ne doit pas bloquer tout le monde, mais une adresse ne doit pas non plus
    // pouvoir être inondée de codes).
    if (request.method === "POST" && url.pathname === "/signup/send-code") {
      const parsed = await parseJsonBody<SendSignupCodeRequest>(request);
      if (!parsed.ok) return parsed.response;
      if (!(await checkRateLimit(env, `signup-send:ip:${ip}`, 30, 3600))) return tooManyRequests();
      if (!(await checkRateLimit(env, `signup-send:email:${String(parsed.data.email).trim().toLowerCase()}`, 5, 3600))) {
        return tooManyRequests();
      }
      return sendSignupCode(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/signup/verify-code") {
      if (!(await checkRateLimit(env, `signup-verify:ip:${ip}`, 30, 900))) return tooManyRequests();
      const parsed = await parseJsonBody<VerifySignupCodeRequest>(request);
      if (!parsed.ok) return parsed.response;
      return verifySignupCode(env, parsed.data);
    }

    if (request.method === "POST" && url.pathname === "/forgot-password") {
      const parsed = await parseJsonBody<ForgotPasswordRequest>(request);
      if (!parsed.ok) return parsed.response;
      if (!(await checkRateLimit(env, `forgot-password:ip:${ip}`, 3, 3600))) return tooManyRequests();
      if (!(await checkRateLimit(env, `forgot-password:email:${parsed.data.email}`, 3, 3600))) return tooManyRequests();
      return forgotPassword(env, parsed.data);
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
