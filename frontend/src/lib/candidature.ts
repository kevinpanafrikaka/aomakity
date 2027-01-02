import { API_URL } from "./api";
import { IssuerApiError, type RequiredDoc } from "./issuer";

// Dépôt des candidatures aux AO publiés sur AOMakity (28/12/2026). Appels au worker issuer via api-gateway :
//   candidat  : /api/issuer/apply/<id de la carte du fil>
//   émetteur  : /api/issuer/tenders/<id>/applications
// Les dossiers restent fermés jusqu'à la date limite : avant, le serveur ne donne à l'émetteur que leur nombre.

export interface PieceFile {
  index: number; // rang de la pièce dans la liste demandée par l'émetteur
  label: string;
  name: string;
  size: number;
  sha256: string;
  uploadedAt: string; // « AAAA-MM-JJ HH:MM:SS », heure de Conakry (UTC)
}

// Raisons d'un refus : plan (pas de forfait en cours), company (entreprise pas vérifiée), own (AO de sa propre organisation), demo (AO de démonstration).
export type ApplyReason = "plan" | "company" | "own" | "demo";

export interface MyApplicationState {
  tender: {
    id: string;
    title: string;
    reference: string | null;
    orgName: string;
    deadlineAt: string;
    status: "published" | "closed" | "cancelled";
    requiredDocs: RequiredDoc[];
    accepting: boolean;
  };
  reasons: ApplyReason[];
  maxBytes: number;
  application: {
    status: "draft" | "submitted";
    receiptNo: string | null;
    submittedAt: string | null;
    files: PieceFile[];
    missing: number[];
  } | null;
}

// Fiche de l'entreprise au moment du dépôt (jamais RCCM ni NIF).
export interface CandidateCompany {
  nature: string | null;
  orgType: string | null;
  sectors: string[];
  city: string | null;
  cityRegion: string | null;
  foundedYear: number | string | null;
  companySize: string | null;
  website: string | null;
  email: string | null;
  logoKey: string | null;
}

export interface Candidate {
  id: string;
  companyName: string;
  company: CandidateCompany | null;
  receiptNo: string | null;
  submittedAt: string | null;
  files: PieceFile[];
}

export interface IssuerApplications {
  sealed: boolean;
  count: number;
  opensAt: string | null; // null : AO annulé, les dossiers ne s'ouvrent pas
  applications: Candidate[];
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
  const data = (await response.json().catch(() => ({ ok: false }))) as T & { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new IssuerApiError(data.error?.message ?? `Erreur API (${response.status})`, data.error?.code ?? "error");
  return data;
}

const base = (tenderId: string) => `/api/issuer/apply/${encodeURIComponent(tenderId)}`;

// Mes dossiers : ceux à compléter, et ceux déposés (même après la date limite).
export interface MyApplicationSummary {
  tenderId: string;
  title: string;
  deadlineAt: string;
  orgName: string;
  hasImage: boolean;
  status: "draft" | "submitted";
  // accepting = dépôt possible ; closed = dépôt fermé avant la date limite ; opened = l'émetteur peut lire les dossiers.
  state: "accepting" | "closed" | "opened" | "cancelled";
  submittedAt: string | null;
  provided: number; // pièces obligatoires déjà jointes
  required: number;
}
export const fetchMyApplications = () => call<{ applications: MyApplicationSummary[] }>("/api/issuer/apply").then((r) => r.applications);

export const fetchMyApplication = (tenderId: string) => call<MyApplicationState>(base(tenderId));

export const uploadPiece = (tenderId: string, index: number, file: File) =>
  call<MyApplicationState>(`${base(tenderId)}/docs/${index}?name=${encodeURIComponent(file.name)}`, { method: "PUT", body: file, headers: { "Content-Type": "application/pdf" } });

export const removePiece = (tenderId: string, index: number) => call<MyApplicationState>(`${base(tenderId)}/docs/${index}`, { method: "DELETE" });

export const submitApplication = (tenderId: string) => call<MyApplicationState>(`${base(tenderId)}/submit`, { method: "POST" });

export const withdrawApplication = (tenderId: string) => call<MyApplicationState>(`${base(tenderId)}/withdraw`, { method: "POST" });

export const myPieceUrl = (tenderId: string, index: number) => `${API_URL}${base(tenderId)}/docs/${index}`;

export const fetchIssuerApplications = (id: string) => call<IssuerApplications>(`/api/issuer/tenders/${id}/applications`);

export const applicationPieceUrl = (id: string, applicationId: string, index: number) => `${API_URL}/api/issuer/tenders/${id}/applications/${applicationId}/docs/${index}`;

// « AAAA-MM-JJ HH:MM[:SS] » (UTC = heure de Conakry) → « 28 décembre 2026 à 14 h 05 ».
const DAY = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function formatStamp(value: string): string {
  const [date = "", time = "00:00"] = value.split(" ");
  return `${DAY.format(Date.parse(`${date}T00:00:00Z`))} à ${time.slice(0, 5).replace(":", " h ")}`;
}

export const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`);
