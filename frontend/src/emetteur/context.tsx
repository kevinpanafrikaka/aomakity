import { createContext, useContext } from "react";
import type { MyProfile } from "../lib/api";
import type { IssuerLists, IssuerOrg, IssuerTender } from "../lib/issuer";

// Données chargées une fois par le cadre de l'espace émetteur et partagées par ses pages.
export interface IssuerSpace {
  me: MyProfile;
  org: IssuerOrg | null;
  setOrg: (org: IssuerOrg) => void;
  verified: boolean;
  lists: IssuerLists;
  tenders: IssuerTender[];
  reloadTenders: () => Promise<void>;
  balance: number | null;
  reloadBalance: () => void;
  query: string;
}

export const IssuerSpaceContext = createContext<IssuerSpace | null>(null);

export function useIssuerSpace(): IssuerSpace {
  const value = useContext(IssuerSpaceContext);
  if (!value) throw new Error("useIssuerSpace hors de l'espace émetteur");
  return value;
}
