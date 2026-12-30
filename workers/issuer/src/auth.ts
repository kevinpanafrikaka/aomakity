import type { CompanyCard, Env, Viewer } from "./types";

// Identité de la personne connectée : le worker user décode le cookie de session (route /internal/whoami). Ce worker
// n'a donc pas besoin de JWT_SECRET. Pas de session valide → null.
export async function whoami(request: Request, env: Env): Promise<Viewer | null> {
  const cookie = request.headers.get("Cookie");
  if (!cookie) return null;
  try {
    const response = await env.USER.fetch("https://user/internal/whoami", { headers: { Cookie: cookie } });
    if (!response.ok) return null;
    const data = await response.json<{ ok: boolean; userId?: string; isAdmin?: boolean; companyVerified?: boolean; companyId?: string; companyName?: string | null; companyCard?: CompanyCard | null; plan?: string }>();
    if (!data.ok || !data.userId) return null;
    const plan = data.plan === "pro" || data.plan === "entreprise" ? data.plan : "free";
    return {
      userId: data.userId,
      isAdmin: data.isAdmin === true,
      companyVerified: data.companyVerified === true,
      companyId: data.companyId ?? null,
      companyName: data.companyName ?? null,
      companyCard: data.companyCard ?? null,
      plan,
    };
  } catch {
    return null;
  }
}
