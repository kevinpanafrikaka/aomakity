import { useNavigate, useLocation } from "react-router-dom";
import { AlertTriangle, Banknote, Bot, Database, Flag, Globe2, LayoutGrid, Users, Activity, PanelBottom } from "lucide-react";
import type { MyProfile } from "../../lib/api";
import Shell, { type BottomNavItem, type NavItem } from "./Shell";
import { appHref } from "../../lib/urls";

export const ADMIN_SECTIONS = ["fiches", "donnees", "signalements", "sources", "utilisateurs", "abonnements", "cout-ia", "status", "site"] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number] | "vue-ensemble";
export function adminSectionOf(pathname: string): AdminSection {
  const first = /^\/admin\/([^/]+)/.exec(pathname)?.[1];
  return (ADMIN_SECTIONS as readonly string[]).includes(first ?? "") ? (first as AdminSection) : "vue-ensemble";
}

// Version admin (10/10/2026, demande de Kevin) : même coquille que l'espace normal (Shell.tsx). Colonne de gauche
// (ordinateur) = les 7 onglets ; barre du bas (mobile, 5 au plus) = les 5 que Kevin a choisis lui-même pour la
// navigation en déplacement (vue d'ensemble, statut, coût IA, abonnements, utilisateurs) — fiches/signalements/
// sources restent accessibles par la colonne de gauche seulement.
export default function AdminLayout({ me, onLogout, children }: { me: MyProfile; onLogout: () => void; children: React.ReactNode }) {
  const navigate = useNavigate();
  const section = adminSectionOf(useLocation().pathname);

  const navGroups: NavItem[][] = [
    [{ key: "vue-ensemble", label: "Vue d'ensemble", Icon: LayoutGrid, active: section === "vue-ensemble", onClick: () => navigate("/admin") }],
    [
      { key: "fiches", label: "Fiches à valider", Icon: Flag, active: section === "fiches", onClick: () => navigate("/admin/fiches") },
      { key: "donnees", label: "Données collectées", Icon: Database, active: section === "donnees", onClick: () => navigate("/admin/donnees") },
      { key: "signalements", label: "Signalements", Icon: AlertTriangle, active: section === "signalements", onClick: () => navigate("/admin/signalements") },
      { key: "sources", label: "Sources", Icon: Globe2, active: section === "sources", onClick: () => navigate("/admin/sources") },
      { key: "site", label: "Site public", Icon: PanelBottom, active: section === "site", onClick: () => navigate("/admin/site") },
    ],
    [
      { key: "utilisateurs", label: "Utilisateurs", Icon: Users, active: section === "utilisateurs", onClick: () => navigate("/admin/utilisateurs") },
      { key: "abonnements", label: "Abonnements", Icon: Banknote, active: section === "abonnements", onClick: () => navigate("/admin/abonnements") },
      { key: "cout-ia", label: "Coût IA", Icon: Bot, active: section === "cout-ia", onClick: () => navigate("/admin/cout-ia") },
    ],
    [{ key: "status", label: "Status", Icon: Activity, active: section === "status", onClick: () => navigate("/admin/status") }],
  ];

  const bottomNav: BottomNavItem[] = [
    { key: "vue-ensemble", label: "Vue d'ensemble", short: "Accueil", Icon: LayoutGrid, active: section === "vue-ensemble", onClick: () => navigate("/admin") },
    { key: "status", label: "Status", short: "Status", Icon: Activity, active: section === "status", onClick: () => navigate("/admin/status") },
    { key: "cout-ia", label: "Coût IA", short: "Coût IA", Icon: Bot, active: section === "cout-ia", onClick: () => navigate("/admin/cout-ia") },
    { key: "abonnements", label: "Abonnements", short: "Abonnés", Icon: Banknote, active: section === "abonnements", onClick: () => navigate("/admin/abonnements") },
    { key: "utilisateurs", label: "Utilisateurs", short: "Comptes", Icon: Users, active: section === "utilisateurs", onClick: () => navigate("/admin/utilisateurs") },
  ];

  return (
    <Shell me={me} navGroups={navGroups} bottomNav={bottomNav} modeSwitch={{ label: "Revenir à mon espace", href: appHref("/app") }} onLogout={onLogout} singleColumn>
      {children}
    </Shell>
  );
}
