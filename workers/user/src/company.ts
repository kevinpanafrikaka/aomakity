import type { AuthedUser, CompanyRow, Env, UpdateCompanyRequest } from "./types";

export async function getCompany(env: Env, auth: AuthedUser): Promise<Response> {
  const company = await env.DB.prepare(`SELECT id, name, sector, region FROM companies WHERE id = ?`)
    .bind(auth.companyId)
    .first<CompanyRow>();

  if (!company) return Response.json({ ok: false, error: { code: "not_found", message: "Entreprise introuvable" } }, { status: 404 });
  return Response.json({ ok: true, company });
}

export async function updateCompany(env: Env, auth: AuthedUser, body: UpdateCompanyRequest): Promise<Response> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (body.name !== undefined) {
    // Nom verrouillé une fois l'entreprise vérifiée (30/12/2026).
    fields.push("name = CASE WHEN domain_verified_at IS NULL THEN ? ELSE name END");
    values.push(body.name);
  }
  if (body.sector !== undefined) {
    fields.push("sector = ?");
    values.push(body.sector);
  }
  if (body.region !== undefined) {
    fields.push("region = ?");
    values.push(body.region);
  }

  if (fields.length > 0) {
    values.push(auth.companyId);
    await env.DB.prepare(`UPDATE companies SET ${fields.join(", ")} WHERE id = ?`)
      .bind(...values)
      .run();
  }

  return getCompany(env, auth);
}
