export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  NOTIFICATION: Fetcher;
  JWT_SECRET: string;
  INTERNAL_SECRET: string;
  VAPID_PUBLIC_KEY?: string;
}

export interface SetPlanRequest {
  userId: string;
  plan: "free" | "pro" | "entreprise";
}

export interface AuthedUser {
  userId: string;
  companyId: string;
  plan: "free" | "pro" | "entreprise";
  isAdmin: boolean;
}

export interface UserProfileRow {
  id: string;
  avatar_key: string | null;
  space: string | null; // soumissionnaire | emetteur (migration 093)
  email: string;
  whatsapp_number: string | null;
  plan: "free" | "pro" | "entreprise";
  email_verified: number;
  full_name: string | null;
  age: number | null;
  profession: string | null;
  referral_source: string | null;
  first_name: string | null;
  last_name: string | null;
  job_role: string | null;
  usage_mode: string | null;
  market_size: string | null;
  experience: string | null;
  city_region: string | null;
  city: string | null;
  free_description: string | null;
  profile_completed_at: string | null;
}

export interface CompanyRow {
  id: string;
  name: string;
  sector: string | null;
  region: string | null;
}

export interface UpdateProfileRequest {
  whatsappNumber?: string | null;
  fullName?: string;
  age?: number;
  profession?: string;
  referralSource?: string;
}

export interface UpdateCompanyRequest {
  name?: string;
  sector?: string;
  region?: string;
}

export interface UpdateAlertsRequest {
  sectors: string[];
  regions: string[];
  // Heure UTC (0-23) du rapport quotidien groupé — Pro et Entreprise. Optionnel : ignoré
  // pour Free (aucun envoi réel).
  digestHour?: number;
  digestEmail?: boolean; // rapport quotidien par email
  instantEmail?: boolean; // alerte instantanée par email (Entreprise)
  reportInApp?: boolean; // rapport du jour dans la cloche
  followsInApp?: boolean; // sources et acheteurs suivis, dans la cloche
  remindersInApp?: boolean; // rappel d'échéance des favoris, dans la cloche
}

// Formulaire de profil complet (voir onboarding.ts et docs/formulaire-profil.md).
export interface ProfileFormRequest {
  firstName: string;
  lastName: string;
  jobRole: string;
  usageMode?: string | null; // facultatif depuis le 26/12/2026 (la nature de l'organisation le remplace)
  sectors?: string[]; // secteurs, régions et types absents tous les trois : la personne seule est modifiée
  regions?: string[];
  allRegions?: boolean; // « Toute la Guinée » : équivaut aux 8 régions
  marketTypes?: string[];
  freeDescription?: string | null;
  whatsappNumber?: string | null;
  referralSource?: string | null; // facultatif depuis le 26/12/2026
  organisation?: unknown; // OrganisationBasics, exigé depuis le 26/12/2026 (validé par parseBasics)
  space?: string; // soumissionnaire | emetteur (écran « Que veux-tu faire ? », 26/12/2026)
}

export interface UpdateOrganisationRequest {
  name?: string;
  nature?: string; // entreprise | independant | ong | public | groupement

  orgType?: string;
  sector?: string; // ancien champ : équivaut à sectors: [sector]
  sectors?: string[]; // 3 au plus, le premier est le principal
  cityRegion?: string;
  city?: string;
  companySize?: string;
  foundedYear?: number | string | null;
  socialLinks?: Record<string, string> | null;
  registrationNumber?: string | null;
  nif?: string | null;
  proEmail?: string | null;
  website?: string | null;
  billingName?: string | null;
  forEntreprise?: boolean;
}
