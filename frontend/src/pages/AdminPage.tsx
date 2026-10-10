import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Flag, Globe2, HeartPulse } from "lucide-react";
import AdminLayout from "../components/app/AdminLayout";
import {
  fetchAdminHealth,
  fetchAdminOverview,
  fetchMyProfile,
  logoutUser,
  type AdminOverview,
  type AdminWorkerHealth,
  type MyProfile,
} from "../lib/api";

// Vue d'ensemble de la version admin (10/10/2026, demande de Kevin : « on a pas encore construit la version
// admin »). V1 volontairement en lecture seule : des chiffres qui s'accumulaient sans nulle part où les voir
// (fiches à valider, signalements, sources, santé des workers) autrement qu'une requête SQL directe. Pas encore
// d'actions (valider une fiche, ignorer un signalement) — à ajouter bloc par bloc une fois chacun discuté avec
// Kevin, pour ne pas construire des boutons pour des cas qui ne servent jamais.
function Tile({ label, value, sub, Icon, tone }: { label: string; value: number; sub?: string; Icon: React.ComponentType<{ className?: string }>; tone?: "urgent" }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="flex items-center gap-2 text-ink-soft">
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="text-sm font-semibold">{label}</span>
      </div>
      <div className={`mt-2 font-head text-3xl font-bold ${tone === "urgent" && value > 0 ? "text-amber-600" : "text-ink"}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-ink-soft">{sub}</div>}
    </div>
  );
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MyProfile | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [health, setHealth] = useState<AdminWorkerHealth[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMyProfile()
      .then((profile) => {
        if (cancelled) return;
        // Pas connecté, ou connecté mais pas admin : l'onglet « Passer en mode admin » n'existe que pour les
        // comptes admin, donc arriver ici autrement n'est pas un usage normal — retour silencieux vers l'espace.
        if (!profile || !profile.isAdmin) navigate("/app", { replace: true });
        else setMe(profile);
      })
      .catch(() => {
        if (!cancelled) navigate("/app", { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    if (!me) return;
    Promise.all([fetchAdminOverview(), fetchAdminHealth()])
      .then(([o, h]) => {
        setOverview(o);
        setHealth(h);
      })
      // 401 ici signifierait que la session a expiré entre le chargement du profil et cet appel — redirige plutôt
      // que d'afficher une page cassée.
      .catch(() => setError("Impossible de charger la vue d'ensemble. Réessaie, ou reviens à ton espace."));
  }, [me]);

  async function handleLogout() {
    await logoutUser().catch(() => undefined);
    navigate("/", { replace: true });
  }

  if (!me) return null;

  const down = health?.filter((w) => w.status !== "up") ?? [];

  return (
    <AdminLayout me={me} onLogout={handleLogout}>
      <div className="space-y-5">
        <div>
          <h1 className="font-head text-2xl font-bold text-ink">Vue d'ensemble</h1>
          <p className="mt-1 text-sm text-ink-soft">Lecture seule pour l'instant — dis-moi ce qu'il faut pouvoir faire depuis ici.</p>
        </div>

        {error && <div className="rounded-xl border border-line bg-white p-4 text-sm text-ink-soft">{error}</div>}

        {overview && (
          <>
            <section>
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Fiches à valider</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Tile label="Entreprises à revoir" value={overview.firms.needsReview} Icon={Flag} tone="urgent" />
                <Tile label="Entreprises en brouillon" value={overview.firms.draft} sub={`sur ${overview.firms.total} fiches`} Icon={Flag} />
                <Tile label="Émetteurs en brouillon" value={overview.buyers.draft} sub={`sur ${overview.buyers.total} fiches`} Icon={Flag} />
              </div>
            </section>

            <section>
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Signalements</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Tile label="Sur des entreprises" value={overview.reports.companies} Icon={AlertTriangle} tone="urgent" />
                <Tile label="Sur des émetteurs" value={overview.reports.buyers} Icon={AlertTriangle} tone="urgent" />
              </div>
            </section>

            <section>
              <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Sources</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Tile label="Actives" value={overview.sources.active} sub={`sur ${overview.sources.total} sources`} Icon={Globe2} />
              </div>
            </section>
          </>
        )}

        <section>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-soft">Santé des workers</h2>
          {health && (
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              {down.length === 0 ? (
                <div className="flex items-center gap-2 p-4 text-sm text-ink">
                  <HeartPulse className="h-4 w-4 text-lime" aria-hidden="true" /> Tous les workers surveillés répondent.
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {down.map((w) => (
                    <li key={w.worker_name} className="flex items-center justify-between p-3 text-sm">
                      <span className="font-semibold text-ink">{w.worker_name}</span>
                      <span className="text-amber-600">en panne · vérifié {new Date(w.checked_at).toLocaleString("fr-FR")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
