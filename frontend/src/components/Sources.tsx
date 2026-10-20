import { useEffect, useState } from "react";
import SectionHeading from "./SectionHeading";
import { SourceAvatar } from "./SourceBadge";
import VerifiedBadge from "./icons/VerifiedBadge";
import { fetchSources, type SourceProfile } from "../lib/api";

// Sources lues en direct (20/10/2026) : avant, quatre logos écrits en dur sous le titre « Des sources officielles
// vérifiées », alors qu'AOMakity en suit une vingtaine et que toutes ne sont pas vérifiées (presse, portails d'emploi).
// Classées par nombre d'appels d'offres en cours, comme dans AOM World.
export default function Sources() {
  const [sources, setSources] = useState<SourceProfile[] | null>(null);

  useEffect(() => {
    fetchSources()
      .then((list) => setSources([...list].sort((a, b) => b.tender_count - a.tender_count || a.name.localeCompare(b.name, "fr"))))
      .catch(() => setSources([]));
  }, []);

  return (
    <section className="px-6 lg:px-10 2xl:px-14 py-16 md:py-24">
      <div className="mx-auto max-w-[1600px]">
        <SectionHeading
          badge="Sources de données"
          pre={sources && sources.length > 0 ? `${sources.length} sources` : "Des sources"}
          highlight="consultées"
          post="automatiquement"
          tone="lime"
          align="left"
        />
        <p className="mt-5 max-w-2xl text-ink-soft">
          Plateformes publiques, bailleurs, organisations régionales et presse. Chaque avis renvoie vers sa source.
        </p>

        {sources && sources.length > 0 && (
          <ul className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {sources.map((s) => (
              <li key={s.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5">
                <SourceAvatar source={s} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span className="truncate text-[15px] font-semibold text-ink">{s.name}</span>
                    {s.verified === 1 && <VerifiedBadge className="h-4 w-4 shrink-0" />}
                  </span>
                  <span className="block text-xs text-ink-soft">
                    {s.tender_count === 0 ? "Aucun AO en cours" : `${s.tender_count} AO en cours`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
