export interface Env {
  DB_USERS: D1Database;
  DB_TENDERS: D1Database;
  EMAIL?: SendEmail; // Cloudflare Email Service
  EMAIL_FROM?: string; // expéditeur sur aomakity.com
  EMAIL_REPLY_TO?: string; // adresse qui reçoit les réponses
  BREVO_API_KEY: string; // secours
  EMAIL_FROM_ADDRESS: string; // expéditeur du secours Brevo
  EVOLUTION_API_URL: string;
  EVOLUTION_API_KEY: string;
  EVOLUTION_INSTANCE: string;
  INTERNAL_SECRET: string;
  ADMIN_ALERT_SECRET?: string; // secret partagé avec le worker monitoring (alertes d'administration)
  ADMIN_EMAIL?: string; // destinataire des alertes d'administration
  PAGE_CLAIM_SECRET?: string; // secret partagé avec le worker tenders (code de vérification d'une Page entreprise)
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_JWK: string; // secret : clé privée VAPID (JWK)
  FRONTEND_URL?: string;
  API_URL?: string;
}

export interface NewTenderMessage {
  tenderId: string;
}

// Message à une personne (cloche, appareil, email si demandé). `url` = chemin dans l'app.
export interface UserNotice {
  userId: string;
  title: string;
  body: string;
  url?: string;
  email?: boolean;
}

export type NotificationQueueMessage = NewTenderMessage | { notice: UserNotice };

export interface Tender {
  id: string;
  title: string;
  summary: string | null;
  buyer: string | null;
  region: string | null;
  sector: string | null;
  deadline_at: string | null;
  source_url: string | null;
  // Ajoutés pour les nouveaux emails (30/09/2026) : titre lisible, nature du marché, présence d'un fichier (PDF ou images).
  display_title?: string | null;
  source?: string | null; // identifiant de la source (source_follows)
  buyer_id?: string | null; // fiche acheteur (buyer_follows)
  procurement_type?: string | null;
  has_file?: number | null;
}

export interface MatchedUser {
  id: string;
  email: string;
  whatsapp_number: string | null;
  plan: "pro" | "entreprise";
  first_name?: string | null;
}
