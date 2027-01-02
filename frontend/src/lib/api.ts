import type { Criteria } from "./issuer";
import { setSessionHint } from "./session";

export const API_URL = import.meta.env.VITE_API_URL as string;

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

// Nombre de sources collectées = fiches de sources publiques (même liste que AOM World), pour que les chiffres des
// pages d'accueil et d'inscription suivent la base au lieu d'un nombre écrit en dur (14/10/2026).
export async function fetchSourceCount(): Promise<number> {
  return (await fetchSources()).length;
}

// Liste des secteurs proposés au filtre (accueil public).
export async function fetchSectors(): Promise<string[]> {
  const response = await fetch(`${API_URL}/api/tenders/sectors`);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { sectors: string[] };
  return data.sectors;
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
  setSessionHint(true);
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
  setSessionHint(true);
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
  setSessionHint(true);
  return { isNewUser: data.isNewUser ?? false };
}

export type Plan = "free" | "pro" | "entreprise";

export interface MyProfile {
  plan: Plan;
  email: string | null;
  firstName: string | null;
  fullFirstName: string | null; // prénom complet, pour préremplir le formulaire de profil
  lastName: string | null;
  profileCompleted: boolean;
  companyReady: boolean; // organisation décrite (nature connue) ; sinon l'app la demande une fois (26/12/2026)
  space: "soumissionnaire" | "emetteur" | null; // choix de l'écran « Que veux-tu faire ? » (null = compte plus ancien)
  sectors: string[];
  regions: string[];
  marketTypes: string[];
  avatarUrl: string | null; // photo de profil
  companyLogoUrl: string | null; // logo de l'entreprise
  companyCoverUrl: string | null; // image de couverture de « Mon entreprise »
  companyName: string | null; // nom de l'organisation (profil Organisation)
  companyRegion: string | null; // région du siège (météo de la carte d'accueil)
  // Champs du formulaire de profil (hors sectors/regions/marketTypes déjà au-dessus), pour préremplir
  // la page Organisation (responsable du compte, ce que tu cherches) sans un second appel réseau.
  jobRole: string;
  usageMode: string;
  freeDescription: string;
  whatsappNumber: string;
  referralSource: string;
  // Version admin (10/10/2026) : juste pour afficher ou non le bouton « Passer en mode admin » — la vraie
  // vérification se refait côté serveur sur chaque route /api/admin/* (voir admin-guard.ts côté api-gateway).
  isAdmin: boolean;
}

// Adresse publique d'une image envoyée (bucket makony-media, servie par le worker user via l'api-gateway).
export function mediaUrl(key: string | null | undefined): string | null {
  return key ? `${API_URL}/api/media/${key}` : null;
}

// 401 → null (pas connecté) : la page /profil renvoie alors vers /inscription.
export async function fetchMyProfile(): Promise<MyProfile | null> {
  const response = await fetch(`${API_URL}/api/users/me`, { credentials: "include" });
  if (response.status === 401) {
    setSessionHint(false);
    return null;
  }
  const data = (await response.json()) as {
    ok: boolean;
    user?: {
      plan: Plan;
      email?: string;
      first_name: string | null;
      last_name: string | null;
      job_role: string | null;
      usage_mode: string | null;
      free_description: string | null;
      whatsapp_number: string | null;
      referral_source: string | null;
    };
    profileCompleted?: boolean;
    companyReady?: boolean;
    space?: "soumissionnaire" | "emetteur" | null;
    profile?: { sectors: string[]; regions: string[]; marketTypes: string[] };
    avatarKey?: string | null;
    companyLogoKey?: string | null;
    companyCoverKey?: string | null;
    companyName?: string | null;
    companyRegion?: string | null;
    isAdmin?: boolean;
    error?: { message: string };
  };
  if (!data.ok || !data.user) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  setSessionHint(true);
  return {
    plan: data.user.plan,
    email: data.user.email ?? null,
    // Seul le premier mot sert aux salutations (« Kevin Kandet Bomboh » → « Kevin ») ; « Jean-Pierre » reste entier.
    firstName: data.user.first_name?.trim().split(/\s+/)[0] || null,
    fullFirstName: data.user.first_name?.trim() || null,
    lastName: data.user.last_name?.trim() || null,
    profileCompleted: data.profileCompleted ?? false,
    // Absent (ancienne version du serveur) : on ne bloque personne.
    companyReady: data.companyReady ?? true,
    space: data.space ?? null,
    sectors: data.profile?.sectors ?? [],
    regions: data.profile?.regions ?? [],
    marketTypes: data.profile?.marketTypes ?? [],
    avatarUrl: mediaUrl(data.avatarKey),
    companyLogoUrl: mediaUrl(data.companyLogoKey),
    companyCoverUrl: mediaUrl(data.companyCoverKey),
    companyName: data.companyName?.trim() || null,
    companyRegion: data.companyRegion ?? null,
    jobRole: data.user.job_role ?? "",
    usageMode: data.user.usage_mode ?? "",
    freeDescription: data.user.free_description ?? "",
    whatsappNumber: data.user.whatsapp_number ?? "",
    referralSource: data.user.referral_source ?? "",
    isAdmin: data.isAdmin === true,
  };
}

export interface ProfileForm {
  firstName: string;
  lastName: string;
  jobRole: string;
  usageMode: string;
  sectors: string[];
  regions: string[];
  allRegions: boolean;
  marketTypes: string[];
  freeDescription: string;
  whatsappNumber: string;
  referralSource: string;
}

// Ce que chaque compte donne sur son organisation à l'inscription (26/12/2026, « un compte = une entreprise »).
export interface OrganisationBasics {
  nature: string;
  orgType: string; // forme OHADA, seulement pour une entreprise
  name: string;
  cityRegion: string;
  city: string;
  certified: boolean; // case « Je certifie… » (obligatoire, 26/12/2026)
}

export const EMPTY_BASICS: OrganisationBasics = { nature: "", orgType: "", name: "", cityRegion: "", city: "", certified: false };

function basicsBody(b: OrganisationBasics) {
  return { ...b, name: b.name.trim(), orgType: b.nature === "entreprise" ? b.orgType : null };
}

// Comptes créés avant le 26/12/2026 : l'organisation seule (le reste du profil existe déjà).
export async function saveOrganisationBasics(basics: OrganisationBasics): Promise<void> {
  const response = await fetch(`${API_URL}/api/organisation/basics`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(basicsBody(basics)),
  });
  const data = (await response.json()) as { ok: boolean; error?: { message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

// Inscription : la personne, ce qu'elle cherche et son organisation. Usage, description et WhatsApp ne sont pas envoyés (le
// serveur garde alors leur valeur).
export async function submitProfile(form: ProfileForm, basics: OrganisationBasics, space?: "soumissionnaire" | "emetteur"): Promise<void> {
  const { usageMode: _usage, freeDescription: _description, whatsappNumber: _phone, ...rest } = form;
  await putProfile({ ...rest, referralSource: form.referralSource || null, organisation: basicsBody(basics), ...(space ? { space } : {}) });
}

interface AccountPerson {
  firstName: string;
  lastName: string;
  jobRole: string;
}

// Page Organisation, carte « Le responsable du compte » : sans secteurs, régions ni types, le serveur n'y touche pas.
export async function savePerson(person: AccountPerson & { whatsappNumber: string }): Promise<void> {
  await putProfile({ firstName: person.firstName, lastName: person.lastName, jobRole: person.jobRole, whatsappNumber: person.whatsappNumber.trim() || null });
  companySaved();
}

// Page Organisation, carte « Ce que tu cherches » : les alertes reprennent ces choix (serveur).
export async function saveSearchPrefs(person: AccountPerson, prefs: { sectors: string[]; regions: string[]; allRegions: boolean; marketTypes: string[] }): Promise<void> {
  const { sectors, regions, allRegions, marketTypes } = prefs;
  await putProfile({ firstName: person.firstName, lastName: person.lastName, jobRole: person.jobRole, sectors, regions, allRegions, marketTypes });
  companySaved();
}

async function putProfile(body: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${API_URL}/api/users/me/profile`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as { ok: boolean; error?: { message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
}

// Nombre d'AO actifs correspondant au profil (écran de fin du formulaire).
export async function fetchMatchCount(sectors: string[], regions: string[], types: string[]): Promise<number> {
  const params = new URLSearchParams({
    sectors: sectors.join(","),
    regions: regions.join(","),
    procurementTypes: types.join(","),
  });
  const response = await fetch(`${API_URL}/api/tenders/count?${params}`);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { total: number };
  return data.total;
}

export interface TenderCard {
  id: string;
  title: string;
  buyer_slug?: string | null; // fiche publique de l'acheteur, si elle existe
  buyer_following?: boolean; // émetteur suivi (utilisateur connecté)
  display_title?: string | null; // titre lisible écrit par l'IA quand le titre d'origine est un nom de fichier (ARMP)
  summary: string | null;
  summary_details?: string | null; // JSON du résumé détaillé (accroche + rubriques), voir parseSummaryDetails
  buyer: string | null;
  region: string | null;
  sector: string | null;
  procurement_type: string | null;
  published_at: string | null;
  deadline_at: string | null;
  source_url: string | null;
  pdf_url: string | null; // clé de stockage du PDF ; sert seulement à savoir s'il existe
  image_count?: number; // pages de l'annonce conservées en images (224 Business)
  source: string;
  stats: TenderStats;
  saved?: boolean; // présent seulement quand l'utilisateur est connecté
  status?: string; // active, closed (attribué), cancelled...
  saved_at?: string; // date d'enregistrement (liste des favoris)
  description?: string | null;
  issuer_card?: string | null; // AO publié sur AOMakity : image, pièces, exigences (voir parseIssuerCard)
  is_new?: boolean; // AO d'une source suivie arrivé depuis la dernière consultation de « Mes sources »
  also_sources?: string | null; // autres sources qui ont publié le même avis (identifiants séparés par des virgules)
}

// Résumé à deux niveaux écrit par l'IA (workers/enrichment/src/details.ts) : l'accroche s'affiche sur la carte, les rubriques au clic sur « Voir plus ».
export interface SummaryDetails {
  accroche: string;
  contexte?: string; // texte accrocheur de la carte (01/10/2026) ; absent des anciens AO, qui gardent l'accroche courte
  nature_avis: string;
  details: Record<string, string | string[] | null>;
}

export function parseSummaryDetails(value: string | null | undefined): SummaryDetails | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<SummaryDetails>;
    if (typeof parsed.accroche !== "string" || !parsed.accroche.trim()) return null;
    const contexte = typeof parsed.contexte === "string" && parsed.contexte.trim() ? parsed.contexte.trim() : undefined;
    return { accroche: parsed.accroche, contexte, nature_avis: String(parsed.nature_avis ?? ""), details: parsed.details ?? {} };
  } catch {
    return null;
  }
}

// Carte d'un AO publié sur AOMakity (workers/issuer/src/publish.ts) : null pour un avis collecté ou un contenu illisible.
export interface IssuerCard {
  org: string;
  logoUrl: string | null;
  hasImage: boolean;
  demo: boolean; // « Démonstration » : marché qui n'est pas réel
  docs: { label: string; required: boolean }[];
  criteria: Criteria;
}

export function parseIssuerCard(value: string | null | undefined): IssuerCard | null {
  if (!value) return null;
  try {
    const card = JSON.parse(value) as { org?: string; logoKey?: string | null; imageKey?: string | null; requiredDocs?: IssuerCard["docs"]; criteria?: Partial<Criteria>; demo?: boolean };
    if (!card.org) return null;
    return {
      org: card.org,
      logoUrl: mediaUrl(card.logoKey),
      hasImage: Boolean(card.imageKey),
      demo: card.demo === true,
      docs: Array.isArray(card.requiredDocs) ? card.requiredDocs : [],
      criteria: { priority: card.criteria?.priority ?? null, items: Array.isArray(card.criteria?.items) ? card.criteria.items : [] },
    };
  } catch {
    return null;
  }
}

export interface TenderStats {
  views: number;
  downloads: number;
  shares: number;
  saves: number;
  opens?: number; // clics sur « Voir l'annonce »
}

export interface TenderPage {
  tenders: TenderCard[];
  total: number;
}

// « Pour toi » : les filtres viennent du profil (OU dans une dimension, ET entre dimensions ; les AO nationaux
// remontent pour toute région). Sans filtre : tous les appels d'offres actifs.
export async function fetchTenders(
  page: number,
  pageSize: number,
  filters?: { sectors: string[]; regions: string[]; marketTypes: string[] },
  sources?: string[],
  extra?: { q?: string; sort?: "recent" | "deadline" | "popular" | "relevance"; deadlineWithin?: number; publishedWithin?: number; includeClosed?: boolean; buyers?: string[]; ids?: string[]; newOnly?: boolean; newFirst?: boolean; prefer?: { sectors: string[]; regions: string[]; marketTypes: string[] } }
): Promise<TenderPage> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (extra?.q) params.set("q", extra.q);
  if (extra?.sort && extra.sort !== "recent") params.set("sort", extra.sort);
  if (extra?.sort === "relevance") params.set("paid", "1"); // demandé seulement par un compte payant (voir tenders/list.ts)
  if (extra?.deadlineWithin) params.set("deadlineWithin", String(extra.deadlineWithin));
  if (extra?.includeClosed) params.set("includeClosed", "1");
  if (extra?.publishedWithin !== undefined) params.set("publishedWithin", String(extra.publishedWithin));
  if (sources && sources.length > 0) params.set("sources", sources.join(","));
  if (extra?.buyers && extra.buyers.length > 0) params.set("buyers", extra.buyers.join(","));
  if (extra?.ids && extra.ids.length > 0) params.set("ids", extra.ids.join(","));
  if (extra?.newOnly) params.set("newOnly", "1");
  if (extra?.newFirst) params.set("newFirst", "1");
  if (extra?.prefer) {
    if (extra.prefer.sectors.length > 0) params.set("prefSectors", extra.prefer.sectors.join(","));
    if (extra.prefer.regions.length > 0) params.set("prefRegions", extra.prefer.regions.join(","));
    if (extra.prefer.marketTypes.length > 0) params.set("prefProcurementTypes", extra.prefer.marketTypes.join(","));
  }
  if (filters) {
    if (filters.sectors.length > 0) params.set("sectors", filters.sectors.join(","));
    if (filters.regions.length > 0) params.set("regions", filters.regions.join(","));
    if (filters.marketTypes.length > 0) params.set("procurementTypes", filters.marketTypes.join(","));
  }
  const response = await fetch(`${API_URL}/api/tenders?${params}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { tenders: TenderCard[]; pagination: { total: number } };
  return { tenders: data.tenders, total: data.pagination.total };
}

// Fichier Excel (Nakry et Nimba) : mêmes filtres et même recherche que le fil, 5 000 lignes au plus.
// On passe par fetch (et non un simple lien) pour profiter du renouvellement de session (lib/session.ts).
export async function downloadTendersExcel(filters: { q?: string; sector?: string; region?: string; type?: string; deadlineWithin?: number; publishedWithin?: number; includeClosed?: boolean; recentFirst?: boolean }): Promise<void> {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.sector) params.set("sector", filters.sector);
  if (filters.region) params.set("region", filters.region);
  if (filters.type) params.set("procurementType", filters.type);
  if (filters.deadlineWithin) params.set("deadlineWithin", String(filters.deadlineWithin));
  if (filters.publishedWithin !== undefined) params.set("publishedWithin", String(filters.publishedWithin));
  if (filters.includeClosed) params.set("includeClosed", "1");
  if (filters.recentFirst) params.set("sort", "recent");
  const response = await fetch(`${API_URL}/api/tenders/export?${params}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `aomakity-appels-d-offres-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Fiche publique d'une source (« compte » dédié, créé et géré par AOMakity).
export interface SourceProfile {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  url: string | null;
  accent_color: string | null;
  initials: string | null;
  managed_by: "makony" | "source";
  verified: number; // 1 = source vérifiée par AOMakity (badge)
  logo_url: string | null; // chemin ou URL du logo ; null = pastille à initiales
  last_success_at: string | null;
  tender_count: number;
  latest_at: string | null;
  follower_count: number;
  closed_count?: number; // AO de la source déjà clôturés (historique)
  total_views: number;
  total_downloads: number;
  following?: boolean; // présent seulement quand l'utilisateur est connecté
  new_count?: number; // nouveaux AO depuis la dernière consultation (sources suivies, utilisateur connecté)
}

export async function fetchSources(): Promise<SourceProfile[]> {
  const response = await fetch(`${API_URL}/api/tenders/sources`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { sources: SourceProfile[] };
  return data.sources;
}

export async function fetchSource(slug: string): Promise<SourceProfile | null> {
  const response = await fetch(`${API_URL}/api/tenders/sources/${encodeURIComponent(slug)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { source: SourceProfile };
  return data.source;
}

// ---- Interactions (vues, téléchargements, partages, enregistrés, suivre) ----

// Affichage d'un compteur seulement à partir de ce seuil (choix de Kevin, 29/09/2026).
export const MIN_COUNT_DISPLAY = 2;

export interface TenderDetail extends TenderCard {
  reference: string | null;
  description: string | null;
  country: string;
  budget_amount: number | null;
  budget_currency: string;
  pdf_url: string | null;
}

export async function fetchTender(id: string): Promise<TenderDetail | null> {
  const response = await fetch(`${API_URL}/api/tenders/${encodeURIComponent(id)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { tender: TenderDetail }).tender;
}

// AO proches par le sens (vecteurs MiniLM, voir workers/tenders/src/similar.ts) : jusqu'à 3 cartes, rien si aucun n'est assez proche.
export async function fetchSimilar(id: string): Promise<TenderCard[]> {
  const response = await fetch(`${API_URL}/api/tenders/${encodeURIComponent(id)}/similar`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const ids = ((await response.json()) as { similar: { id: string }[] }).similar.map((item) => item.id);
  if (ids.length === 0) return [];
  const page = await fetchTenders(1, ids.length, undefined, undefined, { ids });
  return ids.map((id) => page.tenders.find((t) => t.id === id)).filter((t): t is TenderCard => Boolean(t));
}

export function tenderPdfUrl(id: string): string {
  return `${API_URL}/api/tenders/${encodeURIComponent(id)}/pdf`;
}

// Annonce publiée en images : un seul PDF, une page par image (assemblé par le serveur).
export function tenderImagesPdfUrl(id: string): string {
  return `${API_URL}/api/tenders/${encodeURIComponent(id)}/images.pdf`;
}

export async function fetchFavorites(): Promise<TenderCard[] | null> {
  const response = await fetch(`${API_URL}/api/tenders/favorites`, { credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { tenders: TenderCard[] }).tenders;
}

// Identifiant anonyme du navigateur : sert seulement à ne compter qu'une vue par personne et par jour.
function visitorId(): string {
  try {
    let id = localStorage.getItem("makony:visitor");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("makony:visitor", id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

// Comptage silencieux : une erreur ne doit jamais gêner la lecture.
export function recordEvent(tenderId: string, kind: "view" | "download" | "share" | "open"): void {
  void fetch(`${API_URL}/api/tenders/${encodeURIComponent(tenderId)}/event`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, visitor: visitorId() }),
    keepalive: true,
  }).catch(() => undefined);
}

// null = non connecté (l'appelant renvoie vers la connexion).
export async function toggleSave(tenderId: string): Promise<boolean | null> {
  const response = await fetch(`${API_URL}/api/tenders/${encodeURIComponent(tenderId)}/save`, { method: "POST", credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { saved: boolean }).saved;
}

// Mêmes fonctions pour un projet AOM Projets (08/10/2026, carte dans le style des cartes AO) : pas de « download ».
export function recordProjectEvent(aid: string, kind: "view" | "share" | "open"): void {
  void fetch(`${API_URL}/api/tenders/projects/${encodeURIComponent(aid)}/event`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, visitor: visitorId() }),
    keepalive: true,
  }).catch(() => undefined);
}

export async function toggleProjectSave(aid: string): Promise<boolean | null> {
  const response = await fetch(`${API_URL}/api/tenders/projects/${encodeURIComponent(aid)}/save`, { method: "POST", credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { saved: boolean }).saved;
}

// Mêmes fonctions pour un marché prévu AOM Radar (08/10/2026, carte dans le style des cartes AO) : pas de « download ».
export function recordPlannedEvent(id: number, kind: "view" | "share" | "open"): void {
  void fetch(`${API_URL}/api/tenders/planned/${id}/event`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, visitor: visitorId() }),
    keepalive: true,
  }).catch(() => undefined);
}

export async function togglePlannedSave(id: number): Promise<boolean | null> {
  const response = await fetch(`${API_URL}/api/tenders/planned/${id}/save`, { method: "POST", credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { saved: boolean }).saved;
}

// Transactions datées (Datastore officiel IATI, 08/10/2026) : engagements et décaissements de ce projet, chacun
// avec sa date — contrairement à budget_eur/spend_eur qui restent un instantané. Chargées au clic, comme fetchSimilar.
export interface ProjectTransaction {
  type_code: string; // "2" engagement, "3" décaissement
  date: string;
  value: number;
  currency: string | null;
  description: string | null;
}

export async function fetchProjectTransactions(aid: string): Promise<ProjectTransaction[]> {
  const response = await fetch(`${API_URL}/api/tenders/projects/${encodeURIComponent(aid)}/transactions`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { transactions: ProjectTransaction[] }).transactions;
}

export async function toggleFollow(slug: string): Promise<boolean | null> {
  const response = await fetch(`${API_URL}/api/tenders/sources/${encodeURIComponent(slug)}/follow`, { method: "POST", credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { following: boolean }).following;
}

export function markSourceSeen(slug: string): void {
  void fetch(`${API_URL}/api/tenders/sources/${encodeURIComponent(slug)}/seen`, { method: "POST", credentials: "include" }).catch(() => undefined);
}

// Marque plusieurs sources comme vues d'un coup ; `keepalive` laisse la requête partir même si la page se ferme.
export function markSourcesSeen(slugs: string[]): void {
  for (const slug of slugs) {
    void fetch(`${API_URL}/api/tenders/sources/${encodeURIComponent(slug)}/seen`, { method: "POST", credentials: "include", keepalive: true }).catch(() => undefined);
  }
}

export async function fetchFollowedSlugs(): Promise<string[]> {
  const response = await fetch(`${API_URL}/api/tenders/sources/followed`, { credentials: "include" });
  if (response.status === 401) return [];
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { slugs: string[] }).slugs;
}

export interface AlertsSettings {
  sectors: string[];
  regions: string[];
  digestHour: number;
  digestEmail?: boolean; // rapport quotidien par email
  instantEmail?: boolean; // alerte instantanée par email (Entreprise)
  reportInApp?: boolean; // rapport du jour dans la cloche
  followsInApp?: boolean; // sources et acheteurs suivis, dans la cloche
  remindersInApp?: boolean;
  exampleSent?: boolean; // lecture seule : l'exemple a déjà été envoyé // rappel d'échéance des favoris, dans la cloche
}

export interface MyFollow {
  slug: string;
  name: string;
  notify: boolean;
}

export async function fetchMyFollows(): Promise<{ sources: MyFollow[]; buyers: MyFollow[] }> {
  const response = await fetch(`${API_URL}/api/tenders/follows`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as { sources: MyFollow[]; buyers: MyFollow[] };
}

export async function setFollowNotify(kind: "sources" | "buyers", slug: string, enabled: boolean): Promise<void> {
  const response = await fetch(`${API_URL}/api/tenders/${kind}/${encodeURIComponent(slug)}/notify`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) throw new Error(`API ${response.status}`);
}

export async function fetchAlerts(): Promise<AlertsSettings> {
  const response = await fetch(`${API_URL}/api/alerts`, { credentials: "include" });
  const data = (await response.json()) as { ok: boolean; alerts?: AlertsSettings; error?: { message: string } };
  if (!data.ok || !data.alerts) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.alerts;
}

export async function saveAlerts(settings: AlertsSettings): Promise<AlertsSettings> {
  const response = await fetch(`${API_URL}/api/alerts`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
  const data = (await response.json()) as { ok: boolean; alerts?: AlertsSettings; error?: { message: string } };
  if (!data.ok || !data.alerts) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.alerts;
}

// Notification d'exemple (cloche + appareils). Renvoie le nombre d'appareils atteints.
export async function sendTestAlert(): Promise<{ devices: number; registeredDevices: number }> {
  const response = await fetch(`${API_URL}/api/alerts/test`, { method: "POST", credentials: "include" });
  const data = (await response.json()) as { ok: boolean; devices?: number; registeredDevices?: number; error?: { message: string } };
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return { devices: data.devices ?? 0, registeredDevices: data.registeredDevices ?? 0 };
}

// Estimation du volume : AO publiés ces 28 derniers jours qui correspondent aux secteurs ET régions choisis, ramenés à la semaine.
// Null si pas assez de recul pour donner un chiffre honnête.
export async function estimateWeeklyVolume(sectors: string[], regions: string[]): Promise<number | null> {
  if (sectors.length === 0 || regions.length === 0) return null;
  const page = await fetchTenders(1, 1, { sectors, regions, marketTypes: [] }, undefined, { publishedWithin: 28 });
  if (page.total < 4) return null;
  return Math.max(1, Math.round(page.total / 4));
}

// Envoi d'une image déjà redimensionnée (voir lib/image.ts). `target` : photo de profil ou logo d'entreprise.
const IMAGE_PATHS = { avatar: "/api/users/me/avatar", logo: "/api/company/logo", cover: "/api/company/cover" } as const;

// Prévient les écrans ouverts (bandeau « profil incomplet », badge) que l'organisation vient de changer.
export const COMPANY_SAVED = "aom:company-saved";
const companySaved = () => window.dispatchEvent(new Event(COMPANY_SAVED));

export async function uploadProfileImage(target: "avatar" | "logo" | "cover", image: Blob): Promise<string> {
  const path = IMAGE_PATHS[target];
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": image.type || "application/octet-stream" },
    body: image,
  });
  const data = (await response.json().catch(() => null)) as { ok: boolean; key?: string; error?: { message: string } } | null;
  if (!data?.ok || !data.key) throw new Error(data?.error?.message ?? `Erreur API (${response.status})`);
  companySaved();
  return mediaUrl(data.key) as string;
}

export async function deleteProfileImage(target: "avatar" | "logo" | "cover"): Promise<void> {
  const path = IMAGE_PATHS[target];
  const response = await fetch(`${API_URL}${path}`, { method: "DELETE", credentials: "include" });
  if (!response.ok) throw new Error(`Erreur API (${response.status})`);
  companySaved();
}

export async function logoutUser(): Promise<void> {
  setSessionHint(false);
  await fetch(`${API_URL}/api/auth/logout`, { method: "POST", credentials: "include" });
}

export type PaidPlan = "pro" | "entreprise";
export type Period = "monthly" | "annual";

export interface OrganisationForm {
  name: string;
  nature: string; // entreprise | independant | ong | public | groupement
  orgType: string;
  sectors: string[]; // 3 au plus, le premier est le principal
  cityRegion: string;
  city: string;
  companySize: string;
  foundedYear: string; // année de création, saisie en texte (vide = inconnue)
  socialLinks: Record<string, string>; // facebook, linkedin, x, instagram
  registrationNumber: string;
  nif: string;
  proEmail: string;
  website: string;
  billingName: string;
}

export const EMPTY_ORGANISATION: OrganisationForm = {
  name: "",
  nature: "",
  orgType: "",
  sectors: [],
  cityRegion: "",
  city: "",
  companySize: "",
  foundedYear: "",
  socialLinks: {},
  registrationNumber: "",
  nif: "",
  proEmail: "",
  website: "",
  billingName: "",
};

async function readJson<T>(response: Response): Promise<T & { ok: boolean; error?: { code: string; message: string } }> {
  return (await response.json()) as T & { ok: boolean; error?: { code: string; message: string } };
}

interface OrganisationRow {
  name: string;
  nature?: string | null;
  org_type: string | null;
  sector: string | null;
  sectors?: string[] | null;
  city_region: string | null;
  city: string | null;
  company_size: string | null;
  founded_year?: number | null;
  social_links?: Record<string, string> | null;
  registration_number: string | null;
  nif: string | null;
  pro_email: string | null;
  website: string | null;
  billing_name: string | null;
}

// Renvoie aussi les champs à plat (pas seulement « complete ») pour préremplir le formulaire d'édition,
// que ce soit dans le tunnel d'abonnement ou sur la page « Mon entreprise » (05/10/2026).
// complete = formulaire déjà enregistré ; entrepriseReady = tous les champs exigés pour le forfait Entreprise.
// Vérification de l'entreprise (27/12/2026, décision de Kevin) : site web + adresse email du même domaine confirmée
// par un code à 6 chiffres. Pas de document ni d'examen manuel.
export interface CompanyVerification {
  verified: boolean;
  verifiedAt: string | null;
  email: string | null; // adresse confirmée, masquée (co•••@kevin.com)
  domain: string | null; // domaine attendu, null si pas de site ou site non éligible (Facebook, LinkedIn…)
  hasWebsite: boolean;
}

const NO_VERIFICATION: CompanyVerification = { verified: false, verifiedAt: null, email: null, domain: null, hasWebsite: false };

export class CompanyVerifyError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function postVerify<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await readJson<T>(response);
  if (!data.ok) throw new CompanyVerifyError(data.error?.message ?? `Erreur API (${response.status})`, data.error?.code ?? "error");
  return data;
}

export function sendCompanyCode(email: string): Promise<{ maskedEmail: string; expiresInSeconds: number }> {
  return postVerify("/api/organisation/verify/send", { email });
}

export async function confirmCompanyCode(code: string): Promise<CompanyVerification> {
  const data = await postVerify<{ verification: CompanyVerification | null }>("/api/organisation/verify/confirm", { code });
  companySaved();
  return data.verification ?? { ...NO_VERIFICATION, verified: true };
}

export async function fetchOrganisation(): Promise<{ complete: boolean; entrepriseReady: boolean; form: OrganisationForm; verification: CompanyVerification }> {
  const response = await fetch(`${API_URL}/api/organisation`, { credentials: "include" });
  const data = await readJson<{ complete: boolean; entrepriseReady: boolean; organisation: OrganisationRow; verification?: CompanyVerification }>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  const o = data.organisation;
  return {
    verification: data.verification ?? NO_VERIFICATION,
    complete: data.complete,
    entrepriseReady: data.entrepriseReady === true,
    form: {
      name: o.name ?? "",
      nature: o.nature ?? "",
      orgType: o.org_type ?? "",
      sectors: o.sectors?.length ? o.sectors : o.sector ? [o.sector] : [],
      cityRegion: o.city_region ?? "",
      city: o.city ?? "",
      companySize: o.company_size ?? "",
      foundedYear: o.founded_year ? String(o.founded_year) : "",
      socialLinks: o.social_links ?? {},
      registrationNumber: o.registration_number ?? "",
      nif: o.nif ?? "",
      proEmail: o.pro_email ?? "",
      website: o.website ?? "",
      billingName: o.billing_name ?? "",
    },
  };
}

// forEntreprise : enregistrement fait au moment de payer le forfait Entreprise (RCCM, NIF, email pro, site exigés).
export async function saveOrganisation(form: OrganisationForm, options: { forEntreprise?: boolean } = {}): Promise<void> {
  const blankToNull = (v: string) => v.trim() || null;
  const response = await fetch(`${API_URL}/api/organisation`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...form,
      nature: form.nature || undefined,
      orgType: form.nature === "entreprise" || !form.nature ? form.orgType : null,
      sectors: form.sectors,
      sector: form.sectors[0] ?? null, // ancien champ, gardé pour la compatibilité
      cityRegion: blankToNull(form.cityRegion),
      city: blankToNull(form.city),
      companySize: blankToNull(form.companySize),
      foundedYear: blankToNull(form.foundedYear),
      socialLinks: Object.fromEntries(Object.entries(form.socialLinks).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])),
      registrationNumber: blankToNull(form.registrationNumber),
      nif: blankToNull(form.nif),
      proEmail: blankToNull(form.proEmail),
      website: blankToNull(form.website),
      billingName: blankToNull(form.billingName),
      forEntreprise: options.forEntreprise === true,
    }),
  });
  const data = await readJson<Record<string, never>>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  companySaved();
}

// Entreprise trouvée dans l'annuaire Telemo, pour préremplir le formulaire (jamais d'email ni de téléphone).
export interface CompanyMatch {
  id: string;
  canEmail: boolean;
  claimed: boolean;
  name: string;
  regNumber: string;
  nif: string | null;
  orgType: string | null;
  city: string | null;
  website: string | null;
  exact: boolean;
}

export async function lookupCompanies(q: string): Promise<CompanyMatch[]> {
  const response = await fetch(`${API_URL}/api/tenders/companies/lookup?q=${encodeURIComponent(q)}`, { credentials: "include" });
  if (!response.ok) return [];
  const data = (await response.json()) as { ok: boolean; companies?: CompanyMatch[] };
  return data.companies ?? [];
}

// Erreur d'API qui garde son code (ex. « phone_required ») pour que la page puisse réagir.
export class ApiCodeError extends Error {
  readonly code: string | undefined;
  constructor(code: string | undefined, message: string) {
    super(message);
    this.code = code;
  }
}

export interface SubscriptionInfo {
  plan: PaidPlan;
  status: "active" | "expired" | "cancelled";
  current_period_end: string;
  cancelled_at?: string | null;
  auto_renew?: number; // 1 = renouvelé tout seul depuis le solde AOM
  period?: Period;
}

export async function fetchSubscription(): Promise<SubscriptionInfo | null> {
  const response = await fetch(`${API_URL}/api/payment/subscription`, { credentials: "include" });
  const data = await readJson<{ subscription: SubscriptionInfo | null }>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.subscription;
}

// Lien promotionnel (12/10/2026) : vérification publique (pas besoin d'être connecté), pour afficher « 2 mois de
// forfait Entreprise offerts » avant d'envoyer la personne s'inscrire.
export type PromoCheck =
  | { valid: true; plan: PaidPlan; durationDays: number; endsAt: string | null }
  | { valid: false; reason: "not_found" | "already_used" | "expired" };

export async function checkPromoCode(code: string): Promise<PromoCheck> {
  const response = await fetch(`${API_URL}/api/promo/${encodeURIComponent(code)}`);
  const data = await readJson<PromoCheck>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data.valid ? { valid: true, plan: data.plan, durationDays: data.durationDays, endsAt: data.endsAt } : { valid: false, reason: data.reason };
}

export async function redeemPromoCode(code: string): Promise<{ plan: PaidPlan; currentPeriodEnd: string }> {
  const response = await fetch(`${API_URL}/api/promo/${encodeURIComponent(code)}/redeem`, { method: "POST", credentials: "include" });
  const data = await readJson<{ plan: PaidPlan; currentPeriodEnd: string }>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return { plan: data.plan, currentPeriodEnd: data.currentPeriodEnd };
}

// Points AOM (27/12/2026, worker payment). L'API compte en dixièmes d'AOM ; ces fonctions rendent des AOM.
export type AomReason = "purchase" | "gift" | "subscription" | "renewal" | "publish" | "extend" | "refund";
export interface AomMove {
  id: string;
  amount: number; // négatif = dépense
  reason: AomReason;
  label: string | null;
  createdAt: string;
}

async function aomCall<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_URL}/api/payment/aom${path}`, {
    credentials: "include",
    ...(body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await readJson<T>(response);
  if (!data.ok) throw new ApiCodeError(data.error?.code, data.error?.message ?? `Erreur API (${response.status})`);
  return data;
}

export async function fetchWallet(): Promise<{ balance: number; moves: AomMove[] }> {
  const data = await aomCall<{ balance: number; moves: { id: string; delta: number; reason: AomReason; label: string | null; created_at: string }[] }>("");
  return {
    balance: data.balance / 10,
    moves: data.moves.map((m) => ({ id: m.id, amount: m.delta / 10, reason: m.reason, label: m.label, createdAt: m.created_at })),
  };
}

export type AomGiftStatus = "not_open" | "closed" | "needs_verification" | "eligible" | "used" | "received";
export const fetchAomGift = () => aomCall<{ status: AomGiftStatus; aom: number; endsOn: string | null }>("/gift");
export const claimAomGift = () => aomCall<{ status: AomGiftStatus; aom: number }>("/gift", {});

// Ouvre la page de paiement Chariow. `phone` : numéro Mobile Money saisi quand le profil n'en a pas (« phone_required »).
export const buyAom = (pack: number, phone?: string) => aomCall<{ orderId: string; paymentUrl: string }>("/buy", phone ? { pack, phone } : { pack });

export interface AomOrder {
  id: string;
  units: number; // dixièmes d'AOM
  status: "pending" | "paid" | "credited" | "failed";
}
export const fetchAomOrder = async (id: string) => (await aomCall<{ order: AomOrder }>(`/order?id=${encodeURIComponent(id)}`)).order;

// requestId : créé par la page. Renvoyer la même demande (double clic, réseau coupé) ne débite qu'une fois.
export const subscribeWithAom = (input: { plan: PaidPlan; period: Period; autoRenew: boolean; requestId: string }) =>
  aomCall<{ plan: PaidPlan; period: Period; periodEnd: string; autoRenew: boolean }>("/subscribe", input);

export const setAutoRenew = (enabled: boolean) => aomCall<{ autoRenew: boolean }>("/auto-renew", { enabled });

// Page à reprendre après une recharge (la page de paiement fait quitter le site).
const TOPUP_KEY = "makony:after-topup";
export function rememberAfterTopup(path: string | null): void {
  try {
    if (path) sessionStorage.setItem(TOPUP_KEY, path);
    else sessionStorage.removeItem(TOPUP_KEY);
  } catch {
    // stockage indisponible : on perd seulement le bouton « Continuer »
  }
}
export function afterTopup(): string | null {
  try {
    const path = sessionStorage.getItem(TOPUP_KEY);
    return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

// Après connexion : retour vers la page qui avait demandé l'authentification (ex. /abonnement?plan=pro).
const NEXT_KEY = "makony:next";

export function rememberNext(path: string): void {
  try {
    sessionStorage.setItem(NEXT_KEY, path);
  } catch {
    // stockage indisponible : on perd seulement le retour automatique
  }
}

// Ne renvoie qu'un chemin interne (« /… », pas « //hote ») pour qu'aucun lien ne puisse rediriger hors du site.
export function takeNext(): string | null {
  try {
    const path = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

// Résultats d'attribution et marchés prévus, tirés des avis qui ne sont pas des appels d'offres (30/09/2026).
// Regroupés par marché (06/10/2026) : un avis à plusieurs lots est une seule entrée avec plusieurs gagnants dans `lots`,
// pas une entrée par lot — la pagination compte des marchés, pas des lignes de la table awards côté serveur.
export interface AwardLot {
  id: number;
  lot_label: string | null; // « Lot 10 » : null quand l'avis n'a qu'un seul gagnant
  winner: string;
  firm_slug: string | null; // fiche d'entreprise publique du gagnant, si elle existe
  amount: number | null;
  currency: string | null;
  awarded_at: string | null;
}

export interface AwardItem {
  notice_id: string;
  object: string;
  buyer: string | null;
  buyer_slug: string | null; // fiche publique de l'émetteur, si retrouvée via tenders.buyer_id (08/10/2026)
  sector: string | null;
  provisional: number;
  awarded_at: string | null;
  source_url: string | null;
  published_at: string | null;
  source: string; // id de la source qui a publié l'avis d'attribution (ex. "src_dgcmp")
  tender_id: string | null; // appel d'offres d'origine retrouvé, si rapprochement réussi (08/10/2026)
  lots: AwardLot[];
  stats: TenderStats; // mêmes compteurs que les cartes AO (07/10/2026) : notice_id = tenders.id
  saved?: boolean; // présent seulement si l'utilisateur est connecté
  pdf_url: string | null;
  image_count: number;
}

// Compteurs d'interaction d'une carte AOM Radar (08/10/2026, même principe que les AO et AOM Projets).
export interface PlannedInteractionStats {
  views: number;
  shares: number;
  saves: number;
  opens: number; // clics sur « Voir le plan d'origine »
}

export interface PlannedItem {
  id: number;
  buyer: string | null;
  object: string;
  procurement_type: string | null;
  sector: string | null;
  planned_period: string | null;
  estimated_amount: number | null;
  reference: string | null;
  method: string | null;
  deadline_at: string | null;
  award_at: string | null;
  sign_at: string | null;
  start_at: string | null;
  source_id: string | null;
  source_url: string | null; // page d'origine (Telemo/ARMP) ; renseignée sur une minorité de lignes seulement
  created_at: string | null;
  buyer_slug: string | null;
  stats: PlannedInteractionStats;
  saved?: boolean; // présent seulement si l'utilisateur est connecté
}

// Erreur portée par l'accès refusé : « login » (pas connecté) ou « plan » (forfait insuffisant).
export class AccessError extends Error {
  reason: "login" | "plan";
  constructor(reason: "login" | "plan") {
    super(reason);
    this.reason = reason;
  }
}

// Compteurs exacts de la carte d'en-tête d'AOM Awards (06/10/2026) : calculés côté serveur sur tout l'ensemble
// filtré, pas une estimation sur les seuls éléments déjà chargés en page.
export interface AwardStats {
  total: number; // total de marchés attribués sur q/secteur seul, indépendant de la tuile active (08/10/2026)
  lots: number;
  firms: number;
  last30: number;
  provisional: number;
}

// Compteur par secteur, sur q seul (pas le secteur ni la tuile) : affiché sur les pastilles de la carte (08/10/2026).
export interface AwardSectorCount {
  sector: string;
  n: number;
}

// Compteurs de la carte d'en-tête d'AOM Radar (08/10/2026, même mécanique qu'Awards/Projets) : sur q/secteur/type.
// Les marchés sans date de dépôt connue ne sont plus affichés du tout (09/10/2026, décision de Kevin : « pour ne
// pas polluer AOMakity » — 180 marchés sur 222 n'avaient jamais de date, surtout des achats directs simplifiés
// sans période de soumission à planifier). Les prévisions de dépôt à moins de 30 jours restent exclues par défaut
// (comme les dates dépassées) : un AO réel sort toujours plusieurs semaines avant sa date limite, donc une
// prévision aussi proche sans AO déjà vu est presque sûrement une date de plan jamais mise à jour (constaté sur un
// cas réel, demande de Kevin de « corriger les données »).
export interface PlannedStats {
  total: number; // marchés prévus crédibles (avec date connue, ni dépassée ni trop proche par défaut, includePast remontre les deux dernières)
  profileMatch: number; // secteur ET type dans le profil (09/10/2026, tuile « Pour toi »)
}

async function fetchInsights<T, S = AwardStats>(
  path: string,
  page: number,
  q: string,
  sector: string,
  extra?: { includePast?: boolean; tile?: string; sort?: string; prefSectors?: string[]; prefProcurementTypes?: string[]; procurementType?: string }
): Promise<{ items: T[]; total: number; stats?: S; sectors?: AwardSectorCount[] }> {
  const params = new URLSearchParams({ page: String(page) });
  if (extra?.includePast) params.set("includePast", "1");
  if (extra?.tile) params.set("tile", extra.tile);
  if (extra?.sort) params.set("sort", extra.sort);
  if (extra?.procurementType) params.set("procurementType", extra.procurementType);
  if (extra?.prefSectors && extra.prefSectors.length > 0) params.set("prefSectors", extra.prefSectors.join(","));
  if (extra?.prefProcurementTypes && extra.prefProcurementTypes.length > 0) params.set("prefProcurementTypes", extra.prefProcurementTypes.join(","));
  if (q.trim()) params.set("q", q.trim());
  if (sector) params.set("sector", sector);
  const response = await fetch(`${API_URL}/api/tenders/${path}?${params}`, { credentials: "include" });
  if (response.status === 401) throw new AccessError("login");
  if (response.status === 403) throw new AccessError("plan");
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as Record<string, unknown> & { pagination: { total: number }; stats?: S; sectors?: AwardSectorCount[] };
  return { items: (data[path === "awards" ? "awards" : "planned"] as T[]) ?? [], total: data.pagination.total, stats: data.stats, sectors: data.sectors };
}

export const fetchAwards = (page: number, q: string, sector: string, tile?: string, sort?: string) => fetchInsights<AwardItem>("awards", page, q, sector, { tile, sort });
export const fetchPlanned = (
  page: number,
  q: string,
  sector: string,
  includePast = false,
  procurementType = "", // 09/10/2026, menu « Type » : type de marché (Fournitures/Travaux/Services/Consultance)
  // 09/10/2026 : "relevance" classe les marchés du secteur/type suivi en premier (comme le fil Appels d'offres) ;
  // les trois autres sont le menu « Trier » explicite, qui prime sur le profil.
  pref?: { sort?: "relevance" | "deadline" | "recent" | "popular"; prefSectors?: string[]; prefProcurementTypes?: string[] }
) =>
  fetchInsights<PlannedItem, PlannedStats>("planned", page, q, sector, {
    includePast,
    procurementType: procurementType || undefined,
    sort: pref?.sort,
    prefSectors: pref?.prefSectors,
    prefProcurementTypes: pref?.prefProcurementTypes,
  });

// ---- Fiches acheteurs (30/09/2026) ----
export interface BuyerProfile {
  id: string;
  slug: string;
  name: string;
  kind: "public" | "bailleur" | "ong" | "prive";
  description: string | null;
  website: string | null;
  accent_color: string | null;
  initials: string | null;
  logo_url: string | null;
  verified: number; // 1 = coordonnées vérifiées à la main par AOMakity
  open_count: number;
  total_count: number;
  follower_count: number;
  first_at: string | null;
  last_at: string | null;
  managed_by?: "makony" | "source";
  latest_at?: string | null; // arrivée du dernier AO en cours chez AOMakity
  closed_count?: number;
  total_views?: number; // fiche seulement
  total_downloads?: number;
  following?: boolean;
}

export interface BuyerContact {
  kind: "email" | "phone" | "website";
  value: string;
  tender_id: string | null;
  seen_at: string | null;
  tender_title: string | null;
  seen_count: number; // nombre d'avis où ce contact a été vu (dédoublonné côté backend, voir buyers.ts)
}

export interface BuyerDetail {
  buyer: BuyerProfile;
  stats: { sectors: Array<{ label: string; n: number }>; regions: Array<{ label: string; n: number }>; types: Array<{ label: string; n: number }> };
  contacts: BuyerContact[];
  withheld: number; // adresses de personnes non affichées
  sources: Array<{ slug: string; n: number }>; // sources qui ont publié ses avis
}

// ---- Fiches entreprises (02/10/2026) ----
export interface FirmProfile {
  id: string;
  slug: string;
  name: string;
  kind: "entreprise" | "association" | "public" | "groupement" | "personne" | "inconnu";
  origin: "nationale" | "internationale" | null; // posé à la main après vérification, pas deviné depuis le nom
  description: string | null;
  website: string | null;
  accent_color: string | null;
  initials: string | null;
  logo_url: string | null;
  verified: number;
  managed_by?: "makony" | "owner";
  awards_count: number;
  latest_award_at: string | null;
}

// Annuaire (03/10/2026) : une entreprise de la liste est soit une fiche d'attributaire (slug), soit une entreprise inscrite sur Telemo sans fiche (slug null).
export interface CompanyRow {
  id: string;
  slug: string | null;
  name: string;
  kind: "entreprise" | "association" | "public" | "groupement";
  origin: "nationale" | "internationale";
  logo_url: string | null;
  accent_color: string | null;
  initials: string | null;
  verified: number;
  managed_by?: "makony" | "owner";
  awards_count: number;
  reg_number: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  registered_year: number | null;
}

export interface CompaniesResult {
  companies: CompanyRow[];
  kinds: Array<{ kind: string; n: number }>;
  cities: Array<{ name: string; n: number }>;
  counts: { nationale: number; internationale: number };
  pagination: { page: number; pageSize: number; total: number };
}

export interface CompanyRegistry {
  reg_number: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  registered_year: number | null;
}

export async function fetchCompanies(params: { origin?: "nationale" | "internationale"; kind?: string; city?: string; q?: string; awards?: boolean; page?: number }): Promise<CompaniesResult> {
  const search = new URLSearchParams();
  if (params.origin) search.set("origin", params.origin);
  if (params.kind) search.set("kind", params.kind);
  if (params.city) search.set("city", params.city);
  if (params.q) search.set("q", params.q);
  if (params.awards) search.set("awards", "1");
  search.set("page", String(params.page ?? 1));
  const response = await fetch(`${API_URL}/api/tenders/companies?${search.toString()}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as CompaniesResult;
}

// Marchés remportés par une entreprise (GET /tenders/firms/:slug) : une ligne par lot, puisque le gagnant est
// déjà connu (la fiche elle-même) — contrairement à AwardItem (AOM Awards), pas besoin de regrouper par marché.
export interface FirmAwardItem {
  id: number;
  buyer: string | null;
  object: string;
  lot_label?: string | null;
  amount: number | null;
  currency: string | null;
  reference?: string | null;
  awarded_at: string | null;
  provisional: number;
  sector: string | null;
  source_url: string | null;
  published_at: string | null;
}

export interface FirmDetail {
  firm: FirmProfile;
  registry?: CompanyRegistry | null;
  stats: { sectors: Array<{ label: string; n: number }> };
  awards: FirmAwardItem[];
}

export async function fetchFirms(): Promise<FirmProfile[]> {
  const response = await fetch(`${API_URL}/api/tenders/firms`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { firms: FirmProfile[] }).firms;
}

export async function fetchFirm(slug: string): Promise<FirmDetail | null> {
  const response = await fetch(`${API_URL}/api/tenders/firms/${encodeURIComponent(slug)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as FirmDetail & { ok: boolean };
  return { firm: data.firm, stats: data.stats, awards: data.awards };
}

export async function fetchBuyers(): Promise<BuyerProfile[]> {
  const response = await fetch(`${API_URL}/api/tenders/buyers`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { buyers: BuyerProfile[] }).buyers;
}

export async function fetchBuyer(slug: string): Promise<BuyerDetail | null> {
  const response = await fetch(`${API_URL}/api/tenders/buyers/${encodeURIComponent(slug)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as BuyerDetail & { ok: boolean };
  return { buyer: data.buyer, stats: data.stats, contacts: data.contacts, withheld: data.withheld, sources: data.sources ?? [] };
}

// null = non connecté (l'appelant renvoie vers la connexion).
export async function toggleBuyerFollow(slug: string): Promise<boolean | null> {
  const response = await fetch(`${API_URL}/api/tenders/buyers/${encodeURIComponent(slug)}/follow`, { method: "POST", credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { following: boolean }).following;
}

export async function reportCompany(id: string, message: string): Promise<{ ok: boolean; message?: string }> {
  const response = await fetch(`${API_URL}/api/tenders/companies/${encodeURIComponent(id)}/report`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (response.ok) return { ok: true };
  const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  return { ok: false, message: data?.error?.message ?? "Impossible d'envoyer le signalement" };
}

export async function reportBuyer(slug: string, message: string): Promise<{ ok: boolean; message?: string }> {
  const response = await fetch(`${API_URL}/api/tenders/buyers/${encodeURIComponent(slug)}/report`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });
  if (response.ok) return { ok: true };
  const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  return { ok: false, message: data?.error?.message ?? "Impossible d'envoyer le signalement" };
}

// Notifications de la cloche : rapport du jour (Pro et Entreprise) et annonces d'AOMakity (tous les forfaits).
export interface InboxItem {
  id: string;
  type: "report" | "follow" | "reminder" | "team" | "account" | "application" | "evaluate" | "announcement"; // account = solde et forfait ; application = dossier déposé ; evaluate = candidatures ouvertes
  title: string;
  body: string | null;
  link: string | null; // chemin interne (annonces)
  tenderIds: string[]; // AO du rapport
  meta?: { avatar?: { name: string; logo_url: string | null; accent_color: string | null; initials: string | null } | null; deadline?: string }; // logo de la source / de l'acheteur, échéance du rappel
  createdAt: string; // UTC, « AAAA-MM-JJ hh:mm:ss »
  read: boolean;
}

export type Sky = "soleil" | "nuit" | "eclaircies" | "nuit-nuages" | "nuages" | "brume" | "pluie" | "orage";

export interface Weather {
  place: string;
  temperature: number;
  sky: Sky;
  days: { date: string; min: number; max: number; sky: Sky }[];
}

// Région inconnue : le serveur répond pour Conakry. null = météo indisponible.
export async function fetchWeather(region: string | null): Promise<Weather | null> {
  const response = await fetch(`${API_URL}/api/tenders/weather${region ? `?region=${encodeURIComponent(region)}` : ""}`, { credentials: "include" });
  if (!response.ok) return null;
  return ((await response.json()) as { weather?: Weather | null }).weather ?? null;
}

export async function fetchInbox(): Promise<{ items: InboxItem[]; unread: number }> {
  const response = await fetch(`${API_URL}/api/inbox`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as { items: InboxItem[]; unread: number };
}

export async function markInboxRead(item?: Pick<InboxItem, "type" | "id">): Promise<void> {
  await fetch(item ? `${API_URL}/api/inbox/read` : `${API_URL}/api/inbox/read-all`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: item ? JSON.stringify({ type: item.type, id: item.id }) : undefined,
  }).catch(() => undefined);
}

// Autres sources ayant publié le même avis (doublons masqués côté serveur), dans l'ordre reçu, hors sources inconnues ou inactives.
export function alsoSourceProfiles(tender: Pick<TenderCard, "also_sources">, byId: Map<string, SourceProfile>): SourceProfile[] {
  if (!tender.also_sources) return [];
  return tender.also_sources.split(",").map((id) => byId.get(id)).filter((s): s is SourceProfile => !!s);
}

// ---- Projets de développement (02/10/2026) : ONU et grands bailleurs en Guinée, données ouvertes IATI ----
// Compteurs d'interaction d'un projet (08/10/2026, carte dans le style des cartes AO) : pas de « downloads »,
// un projet n'a pas de PDF à télécharger. Nommé à part de ProjectStats (compteurs des tuiles de la carte d'accueil).
export interface ProjectInteractionStats {
  views: number;
  shares: number;
  saves: number;
  opens: number; // clics sur « Voir la fiche d'origine »
}

export interface DevProject {
  aid: string;
  publisher_ref: string;
  publisher: string;
  title: string;
  description: string | null;
  title_fr?: string | null; // traduction française automatique (absente si le texte d'origine est déjà en français)
  description_fr?: string | null;
  status: string | null;
  start_at: string | null;
  end_at: string | null;
  budget_eur: number | null;
  spend_eur: number | null; // déjà décaissé à ce jour (08/10/2026) : instantané, pas une série dans le temps (voir ProjectCard)
  sector: string | null;
  url: string;
  buyer_slug: string | null; // fiche Émetteur du bailleur dans AOM World, si elle existe (08/10/2026)
  buyer_logo_url: string | null;
  stats: ProjectInteractionStats;
  saved?: boolean; // présent seulement si l'utilisateur est connecté
}

// Compteurs de la carte d'accueil : respectent les filtres (recherche, secteur, organisme). « Total » et « Pas
// encore démarré » sont des tuiles non cliquables (info: true, 09/10/2026, demande de Kevin) — ongoing/upcoming
// avaient d'abord été des boutons-filtre, retirés faute d'utilité (381 contre 2 sur les données réelles), puis
// remis en pure information sur demande de Kevin : le chiffre reste une vraie donnée, seul le fait de pouvoir
// cliquer dessus posait problème. Sert aussi à la phrase d'accueil (buildProjectsSentence).
export interface ProjectStats {
  total: number;
  upcoming: number; // start_at dans le futur
  ongoing: number; // déjà démarré (ou date de début inconnue)
  profileMatch: number; // secteur dans prefSectors (09/10/2026, tuile « Pour toi »)
}

export interface ProjectsResult {
  projects: DevProject[];
  publishers: Array<{ ref: string; name: string; n: number }>;
  sectors: Array<{ name: string; n: number }>;
  pagination: { page: number; pageSize: number; total: number };
  stats: ProjectStats;
}

export async function fetchProjects(params: {
  q?: string;
  sector?: string;
  publisher?: string;
  all?: boolean;
  page?: number;
  sort?: "relevance" | "budget" | "deadline" | "popular"; // 09/10/2026 : même menu Trier que le fil Appels d'offres
  prefSectors?: string[];
}): Promise<ProjectsResult> {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.sector) search.set("sector", params.sector);
  if (params.publisher) search.set("publisher", params.publisher);
  if (params.all) search.set("all", "1");
  if (params.sort) search.set("sort", params.sort);
  if (params.prefSectors && params.prefSectors.length > 0) search.set("prefSectors", params.prefSectors.join(","));
  search.set("page", String(params.page ?? 1));
  const response = await fetch(`${API_URL}/api/tenders/projects?${search.toString()}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as ProjectsResult;
}

// Version admin (10/10/2026) : lecture seule en V1 — fiches à valider, signalements, sources, santé des workers.
// Les 3 routes /api/admin/health|stats sont celles qui existaient déjà (protégées par le même garde côté serveur,
// voir admin-guard.ts), seule /api/admin/overview est nouvelle.
export interface AdminOverview {
  reports: { companies: number; buyers: number };
  firms: { total: number; needsReview: number; draft: number };
  buyers: { total: number; draft: number };
  sources: { total: number; active: number };
  claims: { pending: number };
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const response = await fetch(`${API_URL}/api/admin/overview`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as AdminOverview & { ok: boolean };
  return data;
}

export interface AdminWorkerHealth {
  worker_name: string;
  status: string;
  latency_ms: number | null;
  checked_at: string;
}

export async function fetchAdminHealth(): Promise<AdminWorkerHealth[]> {
  const response = await fetch(`${API_URL}/api/admin/health`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; health: AdminWorkerHealth[] };
  return data.health;
}

export interface AdminSource {
  id: string;
  name: string;
  url: string;
  type: string;
  active: number;
  last_success_at: string | null;
  last_error_at: string | null;
  created_at: string;
}

export async function fetchAdminSources(): Promise<AdminSource[]> {
  const response = await fetch(`${API_URL}/api/admin/sources`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; data: AdminSource[] };
  return data.data;
}

export async function toggleAdminSource(id: string): Promise<{ id: string; active: number }> {
  const response = await fetch(`${API_URL}/api/admin/sources/${encodeURIComponent(id)}`, { method: "PUT", credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; data: { id: string; active: number } };
  return data.data;
}

export interface AdminFirm {
  id: string;
  slug: string;
  name: string;
  kind: string;
  needs_review: number;
  profile_public: number;
  verified: number;
  created_at: string;
}

export async function fetchAdminFirms(): Promise<AdminFirm[]> {
  const response = await fetch(`${API_URL}/api/admin/firms`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; firms: AdminFirm[] };
  return data.firms;
}

// Données collectées réservées à l'admin (24/12/2026, décision de Kevin) : mêmes réponses que /tenders/companies et
// /tenders/awards avant leur masquage, lues par /api/admin/companies et /api/admin/awards.
export async function fetchAdminCompanies(params: { origin?: "nationale" | "internationale"; q?: string; awards?: boolean; page?: number }): Promise<CompaniesResult> {
  const search = new URLSearchParams({ page: String(params.page ?? 1) });
  if (params.origin) search.set("origin", params.origin);
  if (params.q) search.set("q", params.q);
  if (params.awards) search.set("awards", "1");
  const response = await fetch(`${API_URL}/api/admin/companies?${search.toString()}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return (await response.json()) as CompaniesResult;
}

export async function fetchAdminAwards(page: number, q: string): Promise<{ items: AwardItem[]; total: number }> {
  const search = new URLSearchParams({ page: String(page) });
  if (q.trim()) search.set("q", q.trim());
  const response = await fetch(`${API_URL}/api/admin/awards?${search.toString()}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { awards: AwardItem[]; pagination: { total: number } };
  return { items: data.awards ?? [], total: data.pagination.total };
}

export interface AdminBuyer {
  id: string;
  slug: string;
  name: string;
  kind: string;
  profile_public: number;
  verified: number;
  created_at: string;
}

export async function fetchAdminBuyers(): Promise<AdminBuyer[]> {
  const response = await fetch(`${API_URL}/api/admin/buyers`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; buyers: AdminBuyer[] };
  return data.buyers;
}

export interface AdminReports {
  companies: { id: number; company_id: string; message: string; user_id: string | null; created_at: string; firm_name: string | null }[];
  buyers: { id: number; buyer_id: string; message: string; user_id: string | null; created_at: string; buyer_name: string | null }[];
}

export async function fetchAdminReports(): Promise<AdminReports> {
  const response = await fetch(`${API_URL}/api/admin/reports`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as AdminReports & { ok: boolean };
  return data;
}

export interface AdminUser {
  id: string;
  email: string;
  plan: Plan;
  is_admin: number;
  email_verified: number;
  first_name: string | null;
  last_name: string | null;
  created_at: string;
}

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  const response = await fetch(`${API_URL}/api/admin/users`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; users: AdminUser[] };
  return data.users;
}

export interface AdminSubscriptions {
  subscriptions: { user_id: string; plan: string; status: string; current_period_end: string; cancelled_at: string | null }[];
  transactions: { id: string; user_id: string; plan: string; period: string; amount: number; currency: string; status: string; created_at: string }[];
}

export async function fetchAdminSubscriptions(): Promise<AdminSubscriptions> {
  const response = await fetch(`${API_URL}/api/admin/subscriptions`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as AdminSubscriptions & { ok: boolean };
  return data;
}

// Lien promotionnel (12/10/2026) : création et liste des codes, depuis l'onglet admin « Abonnements ».
export interface AdminPromoCode {
  code: string;
  plan: Plan;
  duration_days: number;
  note: string | null;
  created_at: string;
  max_uses: number;
  uses: number;
  ends_at: string | null;
  last_user_id: string | null;
  last_redeemed_at: string | null;
}

export async function fetchAdminPromoCodes(): Promise<AdminPromoCode[]> {
  const response = await fetch(`${API_URL}/api/admin/promo`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; codes: AdminPromoCode[] };
  return data.codes;
}

export async function createAdminPromoCode(input: {
  plan: PaidPlan;
  durationDays: number;
  note: string;
  code?: string;
  maxUses?: number;
  endsOn?: string;
}): Promise<AdminPromoCode> {
  const response = await fetch(`${API_URL}/api/admin/promo`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readJson<AdminPromoCode>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return data;
}

export interface AdminUsageRow {
  model: string;
  caller: string;
  calls: number;
  cachedCalls: number;
  promptTokens: number;
  completionTokens: number;
}

export async function fetchAdminUsage(): Promise<AdminUsageRow[]> {
  const response = await fetch(`${API_URL}/api/admin/usage`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; usage: AdminUsageRow[] };
  return data.usage;
}

export interface AdminWorkerStats {
  worker_name: string;
  event_count: number;
  last_event_at: string;
}

export async function fetchAdminStats(): Promise<AdminWorkerStats[]> {
  const response = await fetch(`${API_URL}/api/admin/stats`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const data = (await response.json()) as { ok: boolean; stats: AdminWorkerStats[] };
  return data.stats;
}

// ─── Vérification d'une Page entreprise (13/10/2026) ─────────────────────────────────────────────────────────

export interface MyPageState {
  page: { id: string; slug: string; name: string; kind: string; verified: number; managed_by: string } | null;
  claim: { id: string; method: "telemo" | "document"; status: "code_sent" | "pending_review" | "verified" | "rejected"; company_name: string; note: string | null; created_at: string; decided_at: string | null } | null;
}

export async function fetchMyPage(): Promise<MyPageState> {
  const response = await fetch(`${API_URL}/api/tenders/pages/mine`, { credentials: "include" });
  const data = await readJson<MyPageState>(response);
  if (!data.ok) throw new Error(data.error?.message ?? `Erreur API (${response.status})`);
  return { page: data.page, claim: data.claim };
}

// Erreur portant le code et les détails renvoyés par le serveur (essais restants, blocage…), pour que l'écran réagisse.
export class ClaimApiError extends Error {
  code: string;
  remaining?: number;
  locked?: boolean;
  constructor(message: string, code: string, remaining?: number, locked?: boolean) {
    super(message);
    this.code = code;
    this.remaining = remaining;
    this.locked = locked;
  }
}

async function claimCall<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
  const data = (await response.json().catch(() => ({ ok: false }))) as T & { ok: boolean; error?: { code: string; message: string }; remaining?: number; locked?: boolean };
  if (!data.ok) throw new ClaimApiError(data.error?.message ?? `Erreur API (${response.status})`, data.error?.code ?? "error", data.remaining, data.locked);
  return data;
}

export function startEmailClaim(registryId: string, email: string): Promise<{ claimId: string; maskedEmail: string; expiresInSeconds: number }> {
  return claimCall("/api/tenders/pages/claim/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registryId, email }) });
}

export function verifyEmailClaim(claimId: string, code: string): Promise<{ page: { slug: string; name: string } }> {
  return claimCall("/api/tenders/pages/claim/code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claimId, code }) });
}

export interface DeclaredCompany {
  name: string;
  regNumber: string;
  nif?: string | null;
  orgType?: string | null;
  website?: string | null;
  city?: string | null;
}

export function submitDocumentClaim(file: File, declared: DeclaredCompany, firmId?: string | null): Promise<{ claimId: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("payload", JSON.stringify({ firmId: firmId ?? null, declared }));
  return claimCall("/api/tenders/pages/claim/document", { method: "POST", body: form });
}

export interface AdminClaim {
  id: string;
  user_id: string;
  status: "pending_review" | "verified" | "rejected";
  company_name: string;
  declared: DeclaredCompany | null;
  target_firm_id: string | null;
  document_type: string | null;
  note: string | null;
  created_at: string;
  decided_at: string | null;
}

export async function fetchAdminClaims(status: "pending_review" | "all" = "all"): Promise<AdminClaim[]> {
  const response = await fetch(`${API_URL}/api/admin/claims?status=${status}`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  return ((await response.json()) as { claims: AdminClaim[] }).claims;
}

// Le document est privé : lu avec le cookie de l'admin, affiché dans un nouvel onglet à partir d'une copie locale.
export async function openAdminClaimDocument(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/admin/claims/${id}/document`, { credentials: "include" });
  if (!response.ok) throw new Error(`API ${response.status}`);
  const url = URL.createObjectURL(await response.blob());
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function decideAdminClaim(id: string, approve: boolean, note?: string): Promise<void> {
  await claimCall(`/api/admin/claims/${id}/decision`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve, note }) });
}

// ── Équipes (13/10/2026) : partage du forfait Pro/Entreprise ──────────────────────────────────────────────────────
export interface TeamMemberInfo {
  userId: string;
  name: string;
  email: string;
  joinedAt: string;
}
export interface TeamInviteInfo {
  id: string;
  email: string;
  createdAt: string;
  expiresAt: string;
}
export interface ReceivedInvitation {
  id: string;
  adminName: string;
  companyName: string | null;
  planLabel: string;
  expiresAt: string;
}
export interface TeamState {
  role: "admin" | "member" | "none";
  received?: ReceivedInvitation[]; // invitations en attente sur mon adresse
  plan: Plan;
  ownPlan?: Plan;
  seats?: { max: number; used: number };
  suspended?: boolean; // l'admin n'a plus d'abonnement : les membres sont gardés mais sans forfait
  members?: TeamMemberInfo[];
  invites?: TeamInviteInfo[];
  admin?: { name: string; email: string } | null; // pour un membre
  joinedAt?: string;
}

export class TeamApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function teamCall<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
  const data = await readJson<T>(response);
  if (!data.ok) throw new TeamApiError(data.error?.message ?? `Erreur API (${response.status})`, data.error?.code ?? "error");
  return data;
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function fetchTeam(): Promise<TeamState> {
  return (await teamCall<{ team: TeamState }>("/api/team")).team;
}
export async function inviteTeamMember(email: string): Promise<TeamState> {
  return (await teamCall<{ team: TeamState }>("/api/team/invite", json({ email }))).team;
}
export async function revokeTeamInvite(id: string): Promise<TeamState> {
  return (await teamCall<{ team: TeamState }>("/api/team/invite/revoke", json({ id }))).team;
}
export async function removeTeamMember(userId: string): Promise<TeamState> {
  return (await teamCall<{ team: TeamState }>("/api/team/remove", json({ userId }))).team;
}
export async function leaveTeam(): Promise<void> {
  await teamCall<object>("/api/team/leave", json({}));
}

export interface InvitationPreview {
  emailMasked: string;
  adminName: string;
  companyName: string | null;
  plan: Plan;
  planLabel: string;
  expiresAt: string;
}
export async function fetchInvitation(token: string): Promise<InvitationPreview> {
  return (await teamCall<{ invitation: InvitationPreview }>(`/api/team/invitation?token=${encodeURIComponent(token)}`)).invitation;
}
export async function acceptInvitation(target: { token: string } | { inviteId: string }): Promise<{ plan: Plan }> {
  const data = await teamCall<{ plan: Plan }>("/api/team/accept", json(target));
  // Le forfait et l'entreprise sont écrits dans le cookie d'accès (15 min) : on le renouvelle tout de suite pour que
  // le nouveau membre voie son forfait sans attendre.
  await fetch(`${API_URL}/api/auth/refresh`, { method: "POST", credentials: "include" }).catch(() => undefined);
  return { plan: data.plan };
}
export async function declineInvitation(inviteId: string): Promise<TeamState> {
  return (await teamCall<{ team: TeamState }>("/api/team/decline", json({ inviteId }))).team;
}
