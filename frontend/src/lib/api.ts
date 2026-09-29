const API_URL = import.meta.env.VITE_API_URL as string;

export interface TenderSummary {
  id: string;
  title: string;
  buyer: string | null;
  sector: string | null;
  region: string | null;
  published_at: string | null;
}

export async function fetchRecentTenders(pageSize: number): Promise<TenderSummary[]> {
  const response = await fetch(`${API_URL}/api/tenders?pageSize=${pageSize}`);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { tenders: TenderSummary[] };
  return data.tenders;
}

// pageSize=1 : on ne veut que pagination.total, pas les tenders eux-mêmes.
export async function fetchTenderCount(): Promise<number> {
  const response = await fetch(`${API_URL}/api/tenders?pageSize=1`);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { pagination: { total: number } };
  return data.pagination.total;
}

export async function fetchSectorCount(): Promise<number> {
  const response = await fetch(`${API_URL}/api/tenders/sectors`);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { sectors: string[] };
  return data.sectors.length;
}

// credentials: "include" est nécessaire pour que le navigateur accepte/envoie les cookies
// httpOnly posés par auth malgré le cross-site frontend/api-gateway (voir SameSite=None,
// workers/auth/src/cookies.ts).
// "Kevin@Gmail.com " et "kevin@gmail.com" sont le même compte : l'email part toujours normalisé.
const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export async function registerUser(email: string, password: string, ticket: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email), password, ticket }),
  });
  const data = (await response.json()) as { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

export async function loginUser(email: string, password: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email), password }),
  });
  const data = (await response.json()) as { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

// Flux "un seul champ email, l'app décide" — révèle si le compte existe déjà pour que le
// frontend affiche soit l'étape connexion, soit l'étape création de mot de passe.
export async function checkEmailExists(email: string): Promise<boolean> {
  const response = await fetch(`${API_URL}/api/auth/check-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email) }),
  });
  const data = (await response.json()) as { ok: boolean; exists?: boolean; error?: { message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.exists ?? false;
}

// Toujours résolu sans erreur : le backend répond { ok: true } que l'email existe ou non
// (anti-énumération de comptes), donc le message affiché doit rester générique.
export async function forgotPassword(email: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email) }),
  });
  if (!response.ok) throw new Error(`Erreur API (${response.status})`);
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email), code, newPassword }),
  });
  const data = (await response.json()) as { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

// Inscription en trois temps (28/09/2026) : 1) sendSignupCode envoie un code à un email qui n'a
// pas encore de compte ; 2) verifySignupCode le contrôle et remet un ticket ; 3) registerUser
// crée le compte avec ce ticket. Aucun compte n'existe tant que l'email n'est pas vérifié.
export async function sendSignupCode(email: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/auth/signup/send-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email) }),
  });
  const data = (await response.json()) as { ok: boolean; error?: { code: string; message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

export async function verifySignupCode(email: string, code: string): Promise<string> {
  const response = await fetch(`${API_URL}/api/auth/signup/verify-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: normalizeEmail(email), code }),
  });
  const data = (await response.json()) as { ok: boolean; ticket?: string; error?: { code: string; message: string } };
  if (!data.ok || !data.ticket) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.ticket;
}

export async function googleAuth(idToken: string): Promise<{ isNewUser: boolean }> {
  const response = await fetch(`${API_URL}/api/auth/google`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const data = (await response.json()) as { ok: boolean; isNewUser?: boolean; error?: { message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return { isNewUser: data.isNewUser ?? false };
}
