import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Bookmark, Globe, House, MessageSquare, Radar, Rocket, Trophy } from "lucide-react";
import "../index.css";
import Shell, { type NavItem } from "../components/app/Shell";
import type { MyProfile } from "../lib/api";
import TarifsAom from "./TarifsAom";
import SoldePage from "./SoldePage";
import { Coin } from "./aom";

const view = new URLSearchParams(location.search).get("vue");
const me = { firstName: "Aïssatou", plan: "entreprise", avatarUrl: null, companyLogoUrl: null } as unknown as MyProfile;
const nav = (key: string, label: string, Icon: NavItem["Icon"], active = false): NavItem => ({ key, label, Icon, active, onClick: () => {} });
const CoinIcon = () => <Coin size={26} />;
const groups = [
  [nav("ao", "Appels d'offres", House), nav("fav", "Favoris", Bookmark)],
  [nav("p", "AOM Projets", Rocket), nav("w", "AOM World", Globe), nav("a", "AOM Awards", Trophy), nav("r", "AOM Radar", Radar)],
  [nav("m", "Mes messages", MessageSquare), nav("s", "Mon solde", CoinIcon, true)],
];
const bottom = [
  { ...nav("ao", "Appels d'offres", House), short: "Offres" },
  { ...nav("r", "Radar", Radar), short: "Radar" },
  { ...nav("p", "Projets", Rocket), short: "Projets" },
  { ...nav("w", "World", Globe), short: "World" },
  { ...nav("a", "Awards", Trophy), short: "Awards" },
];

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    {view === "solde" || view === "payer" ? (
      <Shell
        me={me}
        navGroups={groups}
        bottomNav={bottom}
        search={{ value: "", onChange: () => {}, placeholder: "Rechercher", mobilePlaceholder: "Rechercher" }}
        notifications={{ badge: 0, active: false, onClick: () => {} }}
        mobileQuickAction={{ Icon: Bookmark, label: "Favoris", active: false, onClick: () => {} }}
        onLogout={() => {}}
      >
        <SoldePage openConfirm={view === "payer"} />
      </Shell>
    ) : (
      <TarifsAom />
    )}
  </BrowserRouter>
);
