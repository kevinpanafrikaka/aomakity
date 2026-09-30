import type { TenderCard } from "./api";
import { daysUntil } from "./dates";

// Logique de l'écran « Favoris » (30/09/2026). Les favoris sont peu nombreux : tout est chargé d'un coup, puis filtré et
// trié ici. Un favori est « clôturé » quand sa date limite est passée ou que l'avis est annulé / attribué.

export type FavSort = "deadline" | "saved" | "recent";
export type FavTile = "soon" | "closed" | null;

export interface FavFilters {
  sector: string;
  region: string;
  type: string;
  sort: FavSort;
}

export const NO_FAV_FILTERS: FavFilters = { sector: "", region: "", type: "", sort: "deadline" };

export function isClosed(tender: TenderCard): boolean {
  if (tender.status === "cancelled" || tender.status === "closed") return true;
  const left = daysUntil(tender.deadline_at);
  return left !== null && left < 0;
}

export function isSoon(tender: TenderCard): boolean {
  if (isClosed(tender)) return false;
  const left = daysUntil(tender.deadline_at);
  return left !== null && left <= 7;
}

const byDeadline = (a: TenderCard, b: TenderCard) => {
  const da = daysUntil(a.deadline_at);
  const db = daysUntil(b.deadline_at);
  if (da === null && db === null) return (b.saved_at ?? "").localeCompare(a.saved_at ?? "");
  if (da === null) return 1; // sans date limite : après ceux qui ont une échéance
  if (db === null) return -1;
  return da - db;
};

export function sortFavorites(list: TenderCard[], sort: FavSort): TenderCard[] {
  const copy = [...list];
  if (sort === "saved") return copy.sort((a, b) => (b.saved_at ?? "").localeCompare(a.saved_at ?? ""));
  if (sort === "recent") return copy.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
  return copy.sort(byDeadline);
}

// Filtre (secteur, région, type, tuile, recherche) puis trie : les AO ouverts d'abord, les clôturés ensuite.
export function viewFavorites(items: TenderCard[], filters: FavFilters, tile: FavTile, query: string): { list: TenderCard[]; firstClosed: number } {
  const q = query.trim().toLowerCase();
  const kept = items.filter((t) => {
    if (filters.sector && t.sector !== filters.sector) return false;
    if (filters.region && t.region !== filters.region) return false;
    if (filters.type && t.procurement_type !== filters.type) return false;
    if (tile === "soon" && !isSoon(t)) return false;
    if (tile === "closed" && !isClosed(t)) return false;
    if (q && !`${t.display_title ?? ""} ${t.title} ${t.buyer ?? ""} ${t.summary ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const open = sortFavorites(kept.filter((t) => !isClosed(t)), filters.sort);
  const closed = sortFavorites(kept.filter(isClosed), filters.sort === "deadline" ? "saved" : filters.sort);
  return { list: [...open, ...closed], firstClosed: open.length > 0 && closed.length > 0 ? open.length : -1 };
}
