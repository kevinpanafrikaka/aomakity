import { useEffect, useState } from "react";
import { fetchBuyers, fetchFirms, fetchProjects, fetchSources, fetchTenderCount, type BuyerProfile, type FirmProfile, type SourceProfile } from "./api";

// Données de l'accueil d'AOMakity World, partagées entre la carte d'en-tête et le reste de la page (une seule série de requêtes).
export interface WorldData {
  sources: SourceProfile[] | null;
  buyers: BuyerProfile[] | null;
  firms: FirmProfile[] | null;
  projects: { total: number; publishers: number } | null;
  openTotal: number | null; // tous les appels d'offres ouverts (le même chiffre que la carte « Appels d'offres »)
  error: boolean;
}

export function useWorldData(): WorldData {
  const [sources, setSources] = useState<SourceProfile[] | null>(null);
  const [buyers, setBuyers] = useState<BuyerProfile[] | null>(null);
  const [firms, setFirms] = useState<FirmProfile[] | null>(null);
  const [projects, setProjects] = useState<WorldData["projects"]>(null);
  const [openTotal, setOpenTotal] = useState<number | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetchProjects({}).then((r) => setProjects({ total: r.pagination.total, publishers: r.publishers.length })).catch(() => undefined);
    fetchTenderCount().then(setOpenTotal).catch(() => undefined);
    fetchSources().then(setSources).catch(() => setError(true));
    fetchBuyers().then(setBuyers).catch(() => setError(true));
    fetchFirms().then(setFirms).catch(() => setError(true));
  }, []);
  return { sources, buyers, firms, projects, openTotal, error };
}
