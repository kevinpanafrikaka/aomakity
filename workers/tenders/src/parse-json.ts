export async function parseJsonBody<T>(request: Request): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  try {
    return { ok: true, data: await request.json<T>() };
  } catch {
    return {
      ok: false,
      response: Response.json({ ok: false, error: { code: "invalid_body", message: "Corps JSON invalide ou manquant" } }, { status: 400 }),
    };
  }
}
