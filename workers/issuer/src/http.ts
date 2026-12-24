export function ok(data: Record<string, unknown> = {}, status = 200): Response {
  return Response.json({ ok: true, ...data }, { status });
}

export function fail(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ ok: false, error: { code, message, ...extra } }, { status });
}

export async function readJson<T>(request: Request): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  try {
    const data = await request.json<T>();
    if (!data || typeof data !== "object") throw new Error("not an object");
    return { ok: true, data };
  } catch {
    return { ok: false, response: fail(400, "invalid_body", "Corps JSON invalide ou manquant") };
  }
}

// Texte saisi : espaces de bord retirés, vide = null, longueur plafonnée (le contrôle de longueur minimale est fait à part).
export function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.replace(/\u0000/g, "").trim();
  return t ? t.slice(0, max) : null;
}
