import { Check } from "lucide-react";
import Countdown, { TimerPill } from "../Countdown";
import { CardIcon } from "../icons/CardIcon";
import { imageUrl } from "../ImageGallery";
import { formatStamp, type MyApplicationSummary } from "../../lib/candidature";
import { shortDate } from "../../lib/dates";

// « AO suivis » (02/01/2027, idée de Kevin) : les candidatures déposées sur AOMakity et les AO enregistrés, dans un seul onglet.
export type MyView = "candidatures" | "enregistres";
export type AppTile = "draft" | "submitted" | "opened" | null;

// Groupe d'une candidature, pour les tuiles de la carte d'accueil.
export const groupOf = (a: MyApplicationSummary): Exclude<AppTile, null> => (a.status === "draft" ? "draft" : a.state === "opened" ? "opened" : "submitted");

// À compléter et déposées d'abord (échéance la plus proche en tête), puis les dossiers ouverts ou annulés, du plus récent au plus ancien.
export function viewApplications(all: MyApplicationSummary[], tile: AppTile, query: string): MyApplicationSummary[] {
  const q = query.trim().toLowerCase();
  const past = (a: MyApplicationSummary) => a.state === "opened" || a.state === "cancelled";
  return all
    .filter((a) => (!tile || groupOf(a) === tile) && (!q || `${a.title} ${a.orgName}`.toLowerCase().includes(q)))
    .sort((a, b) => Number(past(a)) - Number(past(b)) || (past(a) ? b.deadlineAt.localeCompare(a.deadlineAt) : a.deadlineAt.localeCompare(b.deadlineAt)));
}

const STEPS = ["À préparer", "Déposé", "Ouvert par l'émetteur", "Résultat"];

// Avancement en 4 étapes ; `done` = nombre d'étapes terminées, la suivante est en cours.
function Steps({ done }: { done: number }) {
  return (
    <ol className="grid grid-cols-4" aria-label={`Étape ${done + 1} sur 4 : ${STEPS[done]}`}>
      {STEPS.map((label, index) => (
        <li key={label} className="relative flex flex-col items-center gap-1.5">
          {index > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-2.5 h-0.5 w-full ${index <= done ? "bg-lime" : "bg-ink/15"}`} />}
          <span
            aria-hidden="true"
            className={`relative z-10 flex h-5.5 w-5.5 items-center justify-center rounded-full ${index < done ? "bg-lime text-[#16211a]" : index === done ? "border-2 border-lime bg-white" : "border-2 border-ink/20 bg-white"}`}
          >
            {index < done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index === done ? <span className="h-2 w-2 rounded-full bg-lime" /> : null}
          </span>
          <span className={`px-1 text-center text-xs leading-tight ${index === done ? "font-bold text-ink" : "font-semibold text-ink-soft"}`}>{index === 0 && done > 0 ? "Préparé" : label}</span>
        </li>
      ))}
    </ol>
  );
}

function situation(a: MyApplicationSummary): { done: number; text: string; action: string; primary: boolean } {
  const missing = a.required - a.provided;
  const read = { action: "Voir mon dossier", primary: false };
  const sent = a.submittedAt ? `Déposée le ${formatStamp(a.submittedAt)}.` : "Candidature déposée.";
  if (a.state === "cancelled") return { done: 2, text: "L'émetteur a annulé cet appel d'offres. Ton dossier ne sera pas lu.", ...read };
  if (a.state === "opened") return { done: 3, text: "Les dossiers sont ouverts : l'émetteur peut lire le tien.", ...read };
  if (a.state === "closed") return { done: 2, text: `${sent} Les dépôts sont fermés.`, ...read };
  if (a.status === "submitted") return { done: 2, text: `${sent} Modifiable jusqu'à la date limite.`, ...read };
  return missing > 0
    ? { done: 0, text: `Il manque ${missing} pièce${missing > 1 ? "s" : ""} sur ${a.required}.`, action: "Compléter", primary: true }
    : { done: 1, text: "Dossier complet. Il reste à le déposer.", action: "Déposer", primary: true };
}

export function ApplicationCards({ applications }: { applications: MyApplicationSummary[] }) {
  return (
    <ul className="mt-4 space-y-4">
      {applications.map((a) => {
        const s = situation(a);
        return (
          <li key={a.tenderId} className="rounded-xl border border-line bg-white p-4 sm:p-5">
            <div className="flex gap-4">
              {a.hasImage && <img src={imageUrl(a.tenderId, 1)} alt="" className="hidden aspect-video w-40 shrink-0 self-start rounded-lg object-cover sm:block" />}
              <div className="min-w-0 flex-1">
                <h2 className="font-sans! line-clamp-2 text-[17px] font-bold leading-snug text-ink">{a.title}</h2>
                <p className="mt-0.5 text-sm text-ink-soft">{a.orgName}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] text-ink-soft">
                    <CardIcon name="limite" /> Limite : {shortDate(a.deadlineAt)}
                  </span>
                  {a.state === "cancelled" ? <TimerPill text="Annulé" /> : a.state === "opened" || a.state === "closed" ? <TimerPill text="Clôturé" /> : <Countdown deadline={a.deadlineAt} />}
                </div>
              </div>
            </div>
            {a.state !== "cancelled" && (
              <div className="mt-4 border-t border-line pt-4">
                <Steps done={s.done} />
              </div>
            )}
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-snug text-ink">{s.text}</p>
              <a
                href={`/app/candidature/${encodeURIComponent(a.tenderId)}`}
                className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-5 text-sm font-bold ${s.primary ? "bg-lime text-[#16211a] hover:opacity-90" : "border border-line text-ink hover:border-lime"}`}
              >
                {s.action}
              </a>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// Aucune candidature : ce que l'onglet montrera, et où aller. Un compte gratuit ne peut pas postuler : on le lui dit.
export function ApplicationsEmpty({ free, onBrowse }: { free: boolean; onBrowse: () => void }) {
  return (
    <section className="mt-4 rounded-xl border border-line bg-white p-5 text-center sm:p-8">
      <CardIcon name="candidature" className="mx-auto h-16 w-16" />
      <h2 className="mt-3 font-head text-lg font-bold text-ink">{free ? "Postule avec Nakry ou Nimba" : "Aucune candidature pour l'instant"}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-[15px] leading-relaxed text-ink-soft">
        {free
          ? "Il faut un forfait pour répondre aux appels d'offres publiés sur AOMakity. Tu suivras ensuite chaque dossier ici."
          : "Touche « Postuler » sur un appel d'offres publié sur AOMakity : tu suivras ton dossier ici, étape par étape."}
      </p>
      {free ? (
        <a href="/abonnement" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-lime px-5 text-sm font-bold text-[#16211a] hover:opacity-90">Voir les forfaits</a>
      ) : (
        <button type="button" onClick={onBrowse} className="mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-lime px-5 text-sm font-bold text-[#16211a] hover:opacity-90">
          Parcourir les appels d'offres
        </button>
      )}
    </section>
  );
}
