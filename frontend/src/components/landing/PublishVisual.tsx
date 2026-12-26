import type { CSSProperties } from "react";
import { Inbox, Quote, Sparkles, Timer } from "lucide-react";

// Visuel du hero de « Publier un AO » (26/12/2026, demande de Kevin : même esprit que l'accueil). L'Espace émetteur
// vu de l'intérieur : une notification de dossier reçu, la carte de l'AO avec ses dossiers, et le pré-classement
// de l'IA. Tout est un EXEMPLE (marqué comme tel) : l'Espace émetteur n'existe pas encore, aucun chiffre réel.
// inline : version compacte, placée sous le texte, sous 1 280 px.

// Statuts et niveaux de score inspirés de Mansa Talents (reçues / complètes / retenues / écartées ;
// Faible / Partiel / Bon / Excellent), comme prévu pour l'Espace émetteur.
const STATUSES = [
  { label: "reçues", value: 12, tone: "text-ink" },
  { label: "complètes", value: 9, tone: "text-ink" },
  { label: "retenues", value: 3, tone: "text-lime-deep" },
  { label: "écartées", value: 2, tone: "text-red-600" },
];

const RANKING = [
  { name: "Candidat A", score: 86, label: "Excellent", bar: "bg-lime-deep", chip: "bg-lime/20 text-lime-deep" },
  { name: "Candidat B", score: 74, label: "Bon", bar: "bg-lime", chip: "bg-lime/15 text-lime-deep" },
  { name: "Candidat C", score: 58, label: "Partiel", bar: "bg-amber-400", chip: "bg-amber-100 text-amber-800" },
  { name: "Candidat D", score: 31, label: "Faible", bar: "bg-red-400", chip: "bg-red-50 text-red-700" },
];

export default function PublishVisual({ inline = false }: { inline?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={inline ? "relative mt-9 max-w-xl select-none pr-2 xl:hidden" : "relative hidden select-none xl:block"}
    >
      <div
        style={{ "--d": "250ms" } as CSSProperties}
        className={`hero-in z-20 flex items-center gap-3 rounded-xl bg-white/95 shadow-2xl ring-1 ring-black/5 ${
          inline ? "relative -mb-4 ml-1 w-64 p-2.5" : "absolute -left-8 -top-2 w-72 p-3 xl:w-80"
        }`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
          <Inbox className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-ink">Nouveau dossier reçu</p>
          <p className="truncate text-xs text-ink-soft">Toutes les pièces sont déposées</p>
        </div>
      </div>

      <div className={`hero-in relative z-10 ${inline ? "mt-0" : "mt-12 xl:mt-14"}`}>
        <div className={`rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 ${inline ? "rotate-[1deg] px-4 pb-8 pt-7" : "rotate-[1.5deg] p-5 xl:p-7"}`}>
          <div className="flex items-center gap-2 text-[13px] text-ink-soft">
            <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink-soft">Exemple</span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-ink-soft">
              <Timer className="h-3.5 w-3.5" />
              Clôture dans 6 j
            </span>
          </div>
          <p className={`mt-3 font-bold leading-snug text-ink ${inline ? "text-[15px]" : "text-[16px] xl:mt-4 xl:text-[20px]"}`}>
            Fourniture de matériel informatique pour 3 bureaux régionaux
          </p>
          <div className={`grid grid-cols-4 gap-2 ${inline ? "mt-3" : "mt-4"}`}>
            {STATUSES.map((st) => (
              <div key={st.label} className="rounded-lg bg-surface px-2 py-2.5 text-center">
                <p className={`font-head text-xl font-bold leading-none ${st.tone}`}>{st.value}</p>
                <p className="mt-1 text-[11px] text-ink-soft">{st.label}</p>
              </div>
            ))}
          </div>
          {!inline && (
            <div className="mt-4 rounded-lg bg-[#f3f7ee] p-3 xl:p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lime-deep">
                <Sparkles className="h-3.5 w-3.5" />
                Pré-classement de l'IA
              </p>
              <ul className="mt-2.5 space-y-2.5">
                {RANKING.map((r, i) => (
                  <li key={r.name} className="text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{r.name}</span>
                      <span className="flex items-center gap-2 text-ink-soft">
                        <b className="text-ink">{r.score}</b>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${r.chip}`}>{r.label}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white">
                      <div
                        className={`publish-bar h-full rounded-full ${r.bar}`}
                        style={{ width: `${r.score}%`, "--d": `${600 + i * 150}ms` } as CSSProperties}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex items-start gap-1.5 text-xs leading-snug text-ink-soft">
                <Quote className="mt-0.5 h-3 w-3 shrink-0 text-lime-deep" />
                Chaque note renvoie à un extrait du dossier.
              </p>
            </div>
          )}
        </div>
      </div>

      <div
        style={{ "--d": "500ms" } as CSSProperties}
        className={`hero-in relative z-20 -mt-5 ml-auto rounded-xl bg-lime text-ink shadow-2xl ${
          inline ? "mr-1 w-56 p-2.5" : "mr-6 w-64 p-3 xl:mr-0 xl:w-72 xl:p-4"
        }`}
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">Après la date limite</p>
        <p className="mt-1 text-sm font-bold">Vous vérifiez, vous décidez</p>
      </div>
    </div>
  );
}
