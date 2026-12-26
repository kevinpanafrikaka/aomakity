import { API_URL } from "./api";

// Espace émetteur : organisation et vérification (26/12/2026). Appels au worker issuer via api-gateway (/api/issuer/*).

export type IssuerKind = "public" | "bailleur" | "ong" | "prive";
export type VerificationState = "todo" | "review" | "verified" | "rejected" | "suspended";

export const ISSUER_KINDS: { value: IssuerKind; label: string }[] = [
  { value: "public", label: "Organisme public" },
  { value: "bailleur", label: "Bailleur de fonds ou agence de coopération" },
  { value: "ong", label: "ONG ou association" },
  { value: "prive", label: "Entreprise privée" },
];

export interface IssuerVerification {
  state: VerificationState;
  method: "email" | "document" | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  email: string | null;
  regNumber: string | null;
  hasDocument: boolean;
}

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
  verification: IssuerVerification;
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

export function sendIssuerEmailCode(email: string): Promise<{ maskedEmail: string; expiresInSeconds: number; matchesWebsite: boolean }> {
  return call("/api/issuer/organisation/verify/email", json({ email }));
}

export function confirmIssuerCode(code: string): Promise<{ outcome: "verified" | "under_review"; organisation: IssuerOrg }> {
  return call("/api/issuer/organisation/verify/code", json({ code }));
}

export function submitIssuerDocument(file: File, regNumber: string, nif: string): Promise<{ outcome: "under_review"; organisation: IssuerOrg }> {
  const form = new FormData();
  form.append("file", file);
  form.append("regNumber", regNumber);
  form.append("nif", nif);
  return call("/api/issuer/organisation/verify/document", { method: "POST", body: form });
}

// ── Administration ────────────────────────────────────────────────────────────────────────────────────────────────
export interface AdminIssuerOrg extends Omit<IssuerOrg, "credits" | "phone"> {
  phone: string | null;
  createdBy: string;
  createdAt: string;
  reviewedAt: string | null;
  publishedCount: number;
}

export async function fetchAdminIssuerOrgs(): Promise<AdminIssuerOrg[]> {
  return (await call<{ organisations: AdminIssuerOrg[] }>("/api/admin/issuer/orgs")).organisations;
}

export async function reviewAdminIssuerOrg(id: string, decision: "approve" | "reject" | "suspend", note?: string): Promise<void> {
  await call(`/api/admin/issuer/orgs/${id}/review`, json({ decision, note }));
}

// Le document est privé : lu avec le cookie de l'admin, ouvert dans un nouvel onglet à partir d'une copie locale.
export async function openAdminIssuerDocument(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/admin/issuer/orgs/${id}/document`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
