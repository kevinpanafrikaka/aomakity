import { LayoutGrid } from "lucide-react";
import type { MyProfile } from "../../lib/api";
import Shell, { type NavItem } from "./Shell";

// Version admin (10/10/2026, demande de Kevin) : même coquille que l'espace normal (Shell.tsx). Un seul écran
// construit pour l'instant (vue d'ensemble, lecture seule) : la nav n'a volontairement qu'une entrée plutôt que
// 4 liens dont 3 ne mèneraient nulle part — à étoffer une fois le périmètre de chaque bloc (fiches, signalements,
// sources, santé) discuté avec Kevin et sa propre page construite.
export default function AdminLayout({ me, onLogout, children }: { me: MyProfile; onLogout: () => void; children: React.ReactNode }) {
  const navGroups: NavItem[][] = [[{ key: "vue-ensemble", label: "Vue d'ensemble", Icon: LayoutGrid, active: true, onClick: () => undefined }]];

  return (
    <Shell
      me={me}
      navGroups={navGroups}
      badge="Admin"
      modeSwitch={{ label: "Revenir à mon espace", href: "/app" }}
      onLogout={onLogout}
    >
      {children}
    </Shell>
  );
}
