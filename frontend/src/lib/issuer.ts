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

// Appels d'offres de l'émetteur (28/12/2026) : brouillons et avis publiés.
export interface RequiredDoc {
  label: string;
  required: boolean;
}

export interface Criterion {
  label: string;
  points: number;
}

export interface IssuerTender {
  id: string;
  title: string;
  reference: string | null;
  description: string;
  procurementType: string | null;
  sector: string | null;
  region: string | null;
  deadlineAt: string | null; // « AAAA-MM-JJ HH:MM », heure de Conakry (UTC)
  contactEmail: string | null;
  document: { name: string; size: number } | null;
  image: string | null; // chemin de l'API ; passer par tenderImageUrl
  requiredDocs: RequiredDoc[];
  criteria: Criterion[];
  missing: string[]; // ce qui manque pour publier un brouillon
  status: "draft" | "published" | "closed" | "cancelled";
  tenderId: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface IssuerLists {
  regions: string[];
  sectors: string[];
  procurementTypes: string[];
  publishOpen: boolean;
}

export type TenderFields = Partial<
  Pick<IssuerTender, "title" | "reference" | "description" | "procurementType" | "sector" | "region" | "deadlineAt" | "requiredDocs" | "criteria">
>;

export const tenderImageUrl = (tender: IssuerTender) => (tender.image ? `${API_URL}${tender.image}` : null);
export const tenderDocumentUrl = (id: string) => `${API_URL}/api/issuer/tenders/${id}/document`;

export const fetchIssuerLists = () => call<IssuerLists>("/api/issuer/lists");

export async function fetchIssuerTenders(): Promise<IssuerTender[]> {
  return (await call<{ tenders: IssuerTender[] }>("/api/issuer/tenders")).tenders;
}

export async function fetchIssuerTender(id: string): Promise<IssuerTender> {
  return (await call<{ tender: IssuerTender }>(`/api/issuer/tenders/${id}`)).tender;
}

export async function saveIssuerTender(id: string | null, fields: TenderFields): Promise<IssuerTender> {
  const init = { ...json(fields), method: id ? "PUT" : "POST" };
  return (await call<{ tender: IssuerTender }>(`/api/issuer/tenders${id ? `/${id}` : ""}`, init)).tender;
}

export async function uploadTenderImage(id: string, image: Blob): Promise<void> {
  await call(`/api/issuer/tenders/${id}/image`, { method: "PUT", body: image, headers: { "Content-Type": image.type } });
}

export async function uploadTenderDocument(id: string, file: File): Promise<void> {
  await call(`/api/issuer/tenders/${id}/document?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file, headers: { "Content-Type": "application/pdf" } });
}

export async function deleteTenderDocument(id: string): Promise<void> {
  await call(`/api/issuer/tenders/${id}/document`, { method: "DELETE" });
}

export async function deleteIssuerDraft(id: string): Promise<void> {
  await call(`/api/issuer/tenders/${id}`, { method: "DELETE" });
}

export async function publishIssuerTender(id: string): Promise<void> {
  await call(`/api/issuer/tenders/${id}/publish`, { method: "POST" });
}

// Statut affiché sur les cartes. « Attribué » arrivera avec la publication des résultats.
export type TenderState = "Brouillon" | "En cours" | "À évaluer" | "Attribué" | "Annulé";

export const deadlineMs = (deadline: string) => Date.parse(`${deadline.replace(" ", "T")}:00Z`);

// Étape du formulaire où se corrige chaque élément manquant (missingForPublish du worker issuer) ; le reste (la date) = 3.
const STEP_OF: Record<string, 1 | 2> = { title: 1, procurementType: 1, sector: 1, region: 1, image: 1, descriptionOrDocument: 1, requiredDocs: 2, criteria: 2 };

// Étapes déjà complètes d'un brouillon, et première étape à reprendre. La 3 n'est jamais cochée : un brouillon n'est pas publié.
export function draftProgress(tender: IssuerTender): { done: Record<1 | 2 | 3, boolean>; next: 1 | 2 | 3 } {
  const left = new Set<1 | 2 | 3>(tender.missing.map((key) => STEP_OF[key] ?? 3));
  return { done: { 1: !left.has(1), 2: !left.has(2), 3: false }, next: left.has(1) ? 1 : left.has(2) ? 2 : 3 };
}

export function tenderState(tender: IssuerTender, now = Date.now()): TenderState {
  if (tender.status === "draft") return "Brouillon";
  if (tender.status === "cancelled") return "Annulé";
  if (tender.status === "closed" || (tender.deadlineAt && deadlineMs(tender.deadlineAt) < now)) return "À évaluer";
  return "En cours";
}
