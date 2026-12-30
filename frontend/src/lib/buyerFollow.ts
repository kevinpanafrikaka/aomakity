import { useCallback, useEffect, useState } from "react";
import type { TenderCard } from "./api";

// Suivi d'un émetteur depuis une carte : toutes ses cartes affichées changent ensemble.
const EVENT = "aom:buyer-follow";

export function useBuyerFollow(tender: TenderCard): [boolean, (following: boolean) => void] {
  const slug = tender.buyer_slug;
  const [following, setFollowing] = useState(tender.buyer_following ?? false);
  useEffect(() => {
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<{ slug: string; following: boolean }>).detail;
      if (detail.slug === slug) setFollowing(detail.following);
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [slug]);
  const change = useCallback((next: boolean) => {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { slug, following: next } }));
  }, [slug]);
  return [following, change];
}
