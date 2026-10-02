import { useEffect, useState } from "react";
import { fetchBuyers, fetchProjects, fetchSources, type BuyerProfile, type SourceProfile } from "./api";

// Données de l'accueil d'AOMakity World, partagées entre la carte d'en-tête et le reste de la page (une seule série de requêtes).
export interface WorldData {
  sources: SourceProfile[] | null;
  buyers: BuyerProfile[] | null;
  projects: { total: number; publishers: number } | null;
  error: boolean;
}

export function useWorldData(): WorldData {
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  const [buyers, setBuyers] = useState<BuyerProfile[] | null>(null);
  const [projects, setProjects] = useState<WorldData["projects"]>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetchProjects({}).then((r) => setProjects({ total: r.pagination.total, publishers: r.publishers.length })).catch(() => undefined);
    fetchSources().then(setSources).catch(() => setError(true));
    fetchBuyers().then(setBuyers).catch(() => setError(true));
  }, []);
  return { sources, buyers, projects, error };
}
