import { API_URL } from "./api";

// Espace émetteur : organisation émettrice (26/12/2026). Appels au worker issuer via api-gateway (/api/issuer/*).
// La vérification se fait dans « Mon entreprise » (27/12/2026, décision de Kevin) : une organisation dont l'entreprise
// est vérifiée (site web + email du même domaine) est approuvée automatiquement par le worker issuer.

export type IssuerKind = "public" | "bailleur" | "ong" | "prive";

export const ISSUER_KINDS: { value: IssuerKind; label: string }[] = [
  { value: "public", label: "Organisme public" },
  { value: "bailleur", label: "Bailleur de fonds ou agence de coopération" },
  { value: "ong", label: "ONG ou association" },
  { value: "prive", label: "Entreprise privée" },
];

export interface IssuerOrg {
  id: string;
  name: string;
  kind: IssuerKind;
  email: string;
  phone: string | null;
  website: string | null;
  city: string | null;
  nif: string | null;
  status: "pending" | "approved" | "rejected" | "suspended";
  reviewNote: string | null;
  credits: number;
}

export class IssuerApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
  const data = (await response.json().catch(() => ({ ok: false }))) as T & { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new IssuerApiError(data.error?.message ?? `Erreur API (${response.status})`, data.error?.code ?? "error");
  return data;
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function fetchIssuerOrg(): Promise<IssuerOrg | null> {
  return (await call<{ organisation: IssuerOrg | null }>("/api/issuer/organisation")).organisation;
}

export async function createIssuerOrg(input: { name: string; kind: IssuerKind; email: string; website: string; city: string }): Promise<IssuerOrg> {
  const body = { name: input.name, kind: input.kind, email: input.email, website: input.website || undefined, city: input.city || undefined };
  return (await call<{ organisation: IssuerOrg }>("/api/issuer/organisation", json(body))).organisation;
}
