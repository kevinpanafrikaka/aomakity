import { useEffect, useState } from "react";
import { API_URL } from "./api";

// Réglages du site public (pied de page), modifiables dans l'admin, onglet « Site public » (25/12/2026).
// Un réglage absent = élément masqué (pas de valeur par défaut écrite dans le code).
export interface SiteSettings {
  facebook?: string;
  linkedin?: string;
  instagram?: string;
  tiktok?: string;
  contact_email?: string;
  contact_phone?: string;
  contact_city?: string;
  footer_text?: string;
}

let cache: Promise<SiteSettings> | null = null;

export function fetchSiteSettings(force = false): Promise<SiteSettings> {
  if (!cache || force) {
    cache = fetch(`${API_URL}/api/site-settings`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data: SiteSettings }>) : { data: {} }))
      .then((d) => d.data ?? {})
      .catch(() => ({}));
  }
  return cache;
}

export function useSiteSettings(): SiteSettings | null {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  useEffect(() => {
    let alive = true;
    fetchSiteSettings().then((s) => alive && setSettings(s));
    return () => {
      alive = false;
    };
  }, []);
  return settings;
}

export async function saveSiteSettings(values: SiteSettings): Promise<SiteSettings> {
  const response = await fetch(`${API_URL}/api/admin/site-settings`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const data = (await response.json().catch(() => null)) as {
    ok: boolean;
    data?: SiteSettings;
    error?: { message: string };
  } | null;
  if (!response.ok || !data?.ok) throw new Error(data?.error?.message ?? `Erreur ${response.status}`);
  cache = Promise.resolve(data.data ?? {});
  return data.data ?? {};
}
