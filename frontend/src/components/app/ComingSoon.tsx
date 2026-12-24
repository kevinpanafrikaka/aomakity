import type { ComponentType } from "react";

// Espace « vierge » en attente de données produites sur AOMakity (24/12/2026, décision de Kevin) : AOM Awards et
// l'onglet Entreprises n'affichent plus les données collectées, gardées pour l'admin.
export default function ComingSoon({ Icon, title, text, points }: { Icon: ComponentType<{ className?: string }>; title: string; text: string; points: string[] }) {
  return (
    <section className="mt-4 rounded-xl border border-line bg-white px-5 py-8 text-center sm:px-8">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-lime/15">
        <Icon className="h-6 w-6 text-lime-deep" aria-hidden="true" />
      </span>
      <p className="mt-3 text-[12px] font-bold uppercase tracking-wide text-lime-deep">Bientôt</p>
      <h2 className="mt-1 font-head text-xl font-bold text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-ink-soft">{text}</p>
      <ul className="mx-auto mt-4 max-w-sm space-y-2 text-left text-[14px] text-ink">
        {points.map((p) => (
          <li key={p} className="flex gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-lime" aria-hidden="true" />
            <span>{p}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
