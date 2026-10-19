import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Clock, LoaderCircle, Mail, UserMinus, Users, X } from "lucide-react";
import { Frame } from "../lib/embedded";
import {
  TeamApiError,
  acceptInvitation,
  declineInvitation,
  fetchMyProfile,
  fetchSubscription,
  fetchTeam,
  inviteTeamMember,
  leaveTeam,
  rememberNext,
  removeTeamMember,
  revokeTeamInvite,
  teamTabLabel,
  type MyProfile,
  type ReceivedInvitation,
  type SubscriptionInfo,
  type TeamInviteInfo,
  type TeamMemberInfo,
  type TeamState,
} from "../lib/api";

// « Mon équipe » (13/10/2026, décisions de Kevin) : l'abonné Pro (1 invité) ou Entreprise (3 invités) partage son
// forfait. L'invité rejoint l'entreprise de l'admin et reçoit son forfait tant que l'abonnement de l'admin est actif.
// Seul l'admin invite et retire ; un membre peut quitter l'équipe (il repart avec une fiche entreprise vide).

const toDate = (value: string) => new Date(value.includes("T") ? value : value.replace(" ", "T") + "Z");
const dateFr = (value: string) => toDate(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
const card = "rounded-2xl border border-line bg-white p-5 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-7";
const ghostBtn = "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink disabled:opacity-60";

function Avatar({ name, tone = "lime" }: { name: string; tone?: "lime" | "grey" }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone === "lime" ? "bg-lime/25 text-lime-deep" : "bg-line text-ink-soft"}`}
    >
      {initials(name)}
    </span>
  );
}

// Bouton à deux temps : « Retirer » puis « Confirmer », pour qu'un clic distrait ne retire personne.
function ConfirmButton({ label, confirmLabel, onConfirm, busy }: { label: string; confirmLabel: string; onConfirm: () => void; busy: boolean }) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} disabled={busy} className={ghostBtn}>
        <UserMinus className="h-4 w-4" aria-hidden="true" /> {label}
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      <button type="button" onClick={onConfirm} disabled={busy} className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Chargement" /> : confirmLabel}
      </button>
      <button type="button" onClick={() => setArmed(false)} disabled={busy} className={ghostBtn}>Annuler</button>
    </span>
  );
}

function SeatDots({ used, max }: { used: number; max: number }) {
  return (
    <span className="flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`h-2.5 w-8 rounded-full ${i < used ? "bg-lime" : "bg-line"}`} />
      ))}
    </span>
  );
}

// Bandeau d'en-tête (19/10/2026, demande de Kevin ; forfait redessiné le même jour) : l'entreprise, puis un panneau
// sombre (même langage que la carte du forfait choisi sur /abonnement) où le forfait partagé est l'information
// principale et, pour l'administrateur, le nombre de jours restants. Il n'y a pas de prélèvement automatique : à la
// date de fin, TOUS les membres retombent en Free. 7 jours ou moins (ou abonnement résilié) : chiffre orange et
// rappel « Renouveler ». Le membre n'a pas accès aux données de paiement de l'administrateur : il voit le forfait et
// qui le partage, sans date.
const PLAN_NAME = { pro: "Pro", entreprise: "Entreprise" } as const;

function TeamBanner({
  profile,
  plan,
  isAdmin,
  subscription,
  sharedBy,
}: {
  profile: MyProfile | null;
  plan: string;
  isAdmin: boolean;
  subscription: SubscriptionInfo | null;
  sharedBy?: string;
}) {
  if (plan !== "pro" && plan !== "entreprise") return null;
  const named = profile?.companyProfileComplete && profile.companyName ? profile.companyName : null;
  const end = isAdmin && subscription && subscription.status !== "expired" ? toDate(subscription.current_period_end) : null;
  const days = end ? Math.ceil((end.getTime() - Date.now()) / 86_400_000) : null;
  const cancelled = subscription?.status === "cancelled";
  const urgent = days !== null && days <= 7;
  const warn = days !== null && (urgent || cancelled);
  const endText = end ? dateFr(subscription!.current_period_end) : null;

  return (
    <section aria-label="Entreprise et forfait de l'équipe" className="rounded-2xl border border-line bg-white p-4 shadow-[0_2px_24px_rgba(22,33,26,0.05)] sm:p-5">
      <div className="flex items-center gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface text-ink-soft">
          {profile?.companyLogoUrl ? <img src={profile.companyLogoUrl} alt="" className="h-full w-full object-cover" /> : <Building2 className="h-5 w-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0">
          <p className="break-words font-head text-xl font-bold leading-tight text-ink">{named ?? (isAdmin ? "Ton équipe" : "Équipe partagée")}</p>
          <p className="text-sm text-ink-soft">{isAdmin ? "Tu es l'administrateur" : "Tu es membre de l'équipe"}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4 rounded-xl bg-darker p-4 text-white sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-lime">Forfait de l'équipe</p>
          <p className="mt-1.5 font-head text-3xl font-bold leading-none">{PLAN_NAME[plan]}</p>
          {!isAdmin && sharedBy && <p className="mt-2 text-sm text-white/70">Partagé par {sharedBy}</p>}
        </div>
        {days !== null && endText && (
          <div className="border-t border-white/15 pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0 sm:text-right">
            <p className={`font-head text-3xl font-bold leading-none ${urgent ? "text-amber-300" : "text-white"}`}>
              {days <= 0 ? "Dernier jour" : days}
              {days > 0 && <>{" "}<span className="font-sans text-base font-semibold text-white/70">{days === 1 ? "jour" : "jours"}</span></>}
            </p>
            <p className="mt-2 text-sm text-white/70">
              {cancelled ? "Résilié · l'équipe garde le forfait jusqu'au " : "Actif jusqu'au "}
              <span className="font-semibold text-white">{endText}</span>
            </p>
          </div>
        )}
      </div>

      {isAdmin && !named && (
        <p className="mt-3 text-xs text-ink-soft">
          <a href="/app/organisation" className="font-semibold text-ink underline">Donne un nom à ton entreprise</a> : il apparaîtra ici et dans le menu.
        </p>
      )}

      {isAdmin && warn && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-amber-900">À cette date, toute l'équipe repasse au forfait Free, toi compris : renouvelle avant pour que personne ne perde ses fonctions.</p>
          <a href={`/abonnement?plan=${plan}`} className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65] sm:w-auto">
            Renouveler
          </a>
        </div>
      )}
    </section>
  );
}

function AdminView({ team, onChange }: { team: TeamState; onChange: (t: TeamState) => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const seats = team.seats ?? { max: 0, used: 0 };
  const full = seats.used >= seats.max;
  const members: TeamMemberInfo[] = team.members ?? [];
  const invites: TeamInviteInfo[] = team.invites ?? [];

  async function run(key: string, action: () => Promise<TeamState>, success?: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      onChange(await action());
      if (success) setNotice(success);
      return true;
    } catch (e) {
      setError(e instanceof TeamApiError || e instanceof Error ? e.message : "Une erreur est survenue");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const target = email.trim();
    if (!target) return;
    if (await run("invite", () => inviteTeamMember(target), `Invitation envoyée à ${target}.`)) setEmail("");
  }

  return (
    <>
      {team.suspended && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Ton abonnement n'est plus actif : tes membres gardent leur place mais n'ont plus ton forfait. Dès que tu te réabonnes, ils le retrouvent.{" "}
          <a href="/abonnement" className="font-semibold underline">Me réabonner</a>
        </p>
      )}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-head text-xl font-bold text-ink">Places de l'équipe</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              {seats.max > 0 ? `${seats.used} place${seats.used > 1 ? "s" : ""} sur ${seats.max}, toi compris.` : "Aucune place tant que ton abonnement n'est pas actif."}
            </p>
          </div>
          {seats.max > 0 && <SeatDots used={seats.used} max={seats.max} />}
        </div>

        {seats.max > 0 && (
          <form onSubmit={submit} className="mt-5">
            <label htmlFor="team-email" className="block text-sm font-semibold text-ink">Inviter par email</label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                id="team-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder="collegue@entreprise.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={full || busy !== null}
                className="min-h-11 flex-1 rounded-md border border-line bg-white px-3 text-base text-ink placeholder:text-ink-soft/60 focus:border-lime-deep focus:outline-none disabled:bg-surface"
              />
              <button
                type="submit"
                disabled={full || busy !== null || !email.trim()}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === "invite" ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Chargement" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
                Envoyer l'invitation
              </button>
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              {full
                ? team.ownPlan === "pro"
                  ? "Toutes les places sont prises. Le forfait Entreprise offre 3 invités."
                  : "Toutes les places sont prises."
                : "La personne reçoit un lien valable 7 jours. Elle doit se connecter (ou créer son compte) avec cette adresse."}
            </p>
          </form>
        )}

        {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-md border border-lime/40 bg-lime/10 px-3 py-2 text-sm text-ink">{notice}</p>}
      </section>

      <section className={card}>
        <h2 className="font-head text-xl font-bold text-ink">Membres</h2>
        <ul className="mt-3 divide-y divide-line">
          <li className="flex items-center gap-3 py-3">
            <Avatar name="Toi" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">Toi</p>
              <p className="text-sm text-ink-soft">Administrateur · c'est ton abonnement qui fait vivre l'équipe</p>
            </div>
          </li>
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{m.name}</p>
                <p className="truncate text-sm text-ink-soft">{m.name !== m.email ? `${m.email} · ` : ""}membre depuis le {dateFr(m.joinedAt)}</p>
              </div>
              <ConfirmButton label="Retirer" confirmLabel="Oui, retirer" busy={busy === m.userId} onConfirm={() => run(m.userId, () => removeTeamMember(m.userId))} />
            </li>
          ))}
          {invites.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={i.email} tone="grey" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{i.email}</p>
                <p className="flex items-center gap-1 text-sm text-ink-soft">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Invitation en attente · expire le {dateFr(i.expiresAt)}
                </p>
              </div>
              <button type="button" onClick={() => run(i.id, () => revokeTeamInvite(i.id))} disabled={busy !== null} className={ghostBtn}>
                <X className="h-4 w-4" aria-hidden="true" /> Annuler
              </button>
            </li>
          ))}
        </ul>
        {members.length === 0 && invites.length === 0 && <p className="pb-1 pt-2 text-sm text-ink-soft">Personne d'autre pour l'instant.</p>}
      </section>

      <p className="px-1 text-sm text-ink-soft">
        Ton équipe partage le profil de <a href="/app/organisation" className="font-semibold text-ink underline">ton entreprise</a> : seul toi peux le modifier. Si tu ne te réabonnes pas, chaque membre revient au forfait Free.
      </p>
    </>
  );
}

function MemberView({ team, onLeft }: { team: TeamState; onLeft: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adminName = team.admin?.name ?? "l'administrateur";
  return (
    <section className={card}>
      <div className="flex items-center gap-3">
        <Avatar name={adminName} />
        <div className="min-w-0">
          <h2 className="font-head text-xl font-bold text-ink">Équipe de {adminName}</h2>
          <p className="text-sm text-ink-soft">{team.joinedAt ? `Tu en fais partie depuis le ${dateFr(team.joinedAt)}.` : "Tu fais partie de cette équipe."}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-ink-soft">
        Tu bénéficies du forfait <strong className="text-ink">{team.plan === "entreprise" ? "Entreprise" : team.plan === "pro" ? "Pro" : "Free"}</strong> de l'équipe tant que l'abonnement de {adminName} est actif.
        Le profil de l'entreprise est géré par {adminName}.
      </p>
      <p className="mt-2 text-sm text-ink-soft">Si tu quittes l'équipe, tu perds ce forfait et tu repars avec une fiche entreprise vide.</p>
      {error && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4">
        <ConfirmButton
          label="Quitter l'équipe"
          confirmLabel="Oui, quitter"
          busy={busy}
          onConfirm={async () => {
            setBusy(true);
            setError(null);
            try {
              await leaveTeam();
              onLeft();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Une erreur est survenue");
              setBusy(false);
            }
          }}
        />
      </div>
    </section>
  );
}

// Invitations reçues sur mon adresse : on peut les accepter ou les refuser ici, sans repasser par le lien de l'email.
function ReceivedInvitations({ list, onAccepted, onChange }: { list: ReceivedInvitation[]; onAccepted: () => void; onChange: (t: TeamState) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (list.length === 0) return null;
  return (
    <section className={`${card} border-lime/60`}>
      <h2 className="font-head text-xl font-bold text-ink">{list.length > 1 ? "Invitations reçues" : "Invitation reçue"}</h2>
      <ul className="mt-3 divide-y divide-line">
        {list.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
            <Avatar name={i.adminName} />
            <div className="min-w-[12rem] flex-1">
              <p className="font-semibold text-ink">{i.adminName} t'invite dans son équipe</p>
              <p className="text-sm text-ink-soft">{i.companyName ? `${i.companyName} · ` : ""}forfait {i.planLabel} · valable jusqu'au {dateFr(i.expiresAt)}</p>
            </div>
            <div className="flex gap-2 pl-[52px] sm:pl-0">
              <button
                type="button"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(i.id);
                  setError(null);
                  try {
                    await acceptInvitation({ inviteId: i.id });
                    onAccepted();
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Une erreur est survenue");
                    setBusy(null);
                  }
                }}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-md bg-lime px-4 text-sm font-semibold text-ink hover:bg-[#9ccc65] disabled:opacity-60"
              >
                {busy === i.id ? <LoaderCircle className="h-4 w-4 animate-spin" aria-label="Chargement" /> : "Accepter"}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(i.id);
                  setError(null);
                  try {
                    onChange(await declineInvitation(i.id));
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Une erreur est survenue");
                  } finally {
                    setBusy(null);
                  }
                }}
                className={ghostBtn}
              >
                Refuser
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}

export default function EquipePage() {
  const navigate = useNavigate();
  const [team, setTeam] = useState<TeamState | null>(null);
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const next = await fetchTeam();
      setTeam(next);
      // L'administrateur voit jusqu'à quand son abonnement fait vivre l'équipe (sa propre ligne d'abonnement).
      if (next.role === "admin") fetchSubscription().then(setSubscription).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger ton équipe");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profile = await fetchMyProfile().catch(() => null);
      if (cancelled) return;
      if (!profile) {
        rememberNext("/app/equipe");
        navigate("/inscription", { replace: true });
        return;
      }
      setProfile(profile);
      await load();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Frame
      outerClass="min-h-screen bg-[#fafbf8]"
      header={
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
            <a href="/" className="font-head text-2xl font-bold tracking-tight text-ink">
              AOMakity<span className="text-lime">.</span>
            </a>
            <a href="/app" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-soft hover:bg-line hover:text-ink">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour
            </a>
          </div>
        </header>
      }
      mainClass="mx-auto max-w-3xl px-5 pb-24 pt-8 sm:pt-12"
    >
      <div className="space-y-5">
        <h1 className="break-words font-head text-3xl font-bold text-ink">{profile ? teamTabLabel(profile) : "Mon équipe"}</h1>
        <p className="text-ink-soft">Partage ton forfait avec les personnes de ton entreprise : elles profitent des mêmes fonctions que toi.</p>

        {!team && !error && (
          <div className="flex justify-center py-20">
            <LoaderCircle className="h-8 w-8 animate-spin text-lime" aria-label="Chargement" />
          </div>
        )}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {team?.role === "admin" && !team.suspended && <TeamBanner profile={profile} plan={team.ownPlan ?? "free"} isAdmin subscription={subscription} />}
        {team?.role === "member" && <TeamBanner profile={profile} plan={team.plan ?? "free"} isAdmin={false} subscription={null} sharedBy={team.admin?.name} />}

        {team && team.role !== "member" && <ReceivedInvitations list={team.received ?? []} onAccepted={() => void load()} onChange={setTeam} />}

        {team?.role === "none" && (
          <section className={card}>
            <p className="flex items-center gap-2 font-head text-xl font-bold text-ink">
              <Users className="h-5 w-5 text-lime-deep" aria-hidden="true" /> Travaille à plusieurs
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-ink-soft">
              <li><strong className="text-ink">Pro</strong> : toi + 1 invité</li>
              <li><strong className="text-ink">Entreprise</strong> : toi + 3 invités</li>
            </ul>
            <p className="mt-3 text-sm text-ink-soft">Chaque invité reçoit ton forfait sans payer de son côté. Si ton abonnement s'arrête, l'équipe revient au forfait Free.</p>
            <a href="/abonnement" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-md bg-lime px-5 text-sm font-semibold text-ink hover:bg-[#9ccc65]">
              Voir les forfaits
            </a>
          </section>
        )}
        {team?.role === "admin" && <AdminView team={team} onChange={setTeam} />}
        {team?.role === "member" && <MemberView team={team} onLeft={() => load()} />}
      </div>
    </Frame>
  );
}
