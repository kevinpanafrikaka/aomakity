import { Building2, HeartHandshake, Landmark, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import type { OrganisationBasics } from "../lib/api";
import { CITIES, ENTREPRISE_FORMS, NATURES, REGIONS } from "../lib/profileOptions";
import Dropdown from "./app/Dropdown";

// « Ton organisation » de l'inscription (26/12/2026, décision de Kevin : « un compte = une entreprise ») :
// nature, forme OHADA (entreprise seulement), nom et siège. Le reste (RCCM, NIF, effectif…) se remplit plus tard
// dans « Mon entreprise ». Mêmes règles que le serveur (workers/user/src/organisation.ts, parseBasics).
// Disposition (retour de Kevin, 26/12) : pastilles compactes avec icône, l'aide ne s'affiche que pour le choix fait ;
// les champs suivants n'apparaissent qu'une fois la nature choisie.

const ICONS: Record<string, LucideIcon> = {
  entreprise: Building2,
  independant: UserRound,
  ong: HeartHandshake,
  public: Landmark,
  groupement: UsersRound,
};

const INPUT =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20";

export default function OrganisationBasicsFields({
  value,
  onChange,
  personName,
}: {
  value: OrganisationBasics;
  onChange: (next: OrganisationBasics) => void;
  personName: string; // « Prénom Nom », proposé comme nom pour un indépendant
}) {
  const cities = value.cityRegion ? (CITIES[value.cityRegion] ?? []) : [];
  const chosen = NATURES.find((o) => o.value === value.nature);

  function chooseNature(nature: string) {
    onChange({
      ...value,
      nature,
      orgType: nature === "entreprise" ? value.orgType : "",
      // Un indépendant travaille à son nom : on le propose s'il n'a rien tapé.
      name: nature === "independant" && !value.name.trim() ? personName.trim() : value.name,
    });
  }

  const nameLabel =
    value.nature === "independant" ? "Nom sous lequel tu travailles" : value.nature === "groupement" ? "Nom du groupement" : "Nom de l'organisation";

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-sm font-semibold text-ink">Tu représentes</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {NATURES.map((o) => {
            const on = value.nature === o.value;
            const Icon = ICONS[o.value] ?? Building2;
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => chooseNature(o.value)}
                className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/30 ${
                  on ? "border-lime bg-lime/10 text-ink shadow-[0_0_0_1px_var(--color-lime)]" : "border-line bg-white text-ink-soft hover:border-lime/60 hover:text-ink"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${on ? "text-[#4F7A22]" : "text-ink-soft"}`} aria-hidden="true" />
                <span className="leading-tight">{o.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 min-h-5 text-[13px] text-ink-soft" aria-live="polite">
          {chosen?.hint ?? "Si tu travailles à ton nom, choisis « Indépendant »."}
        </p>
      </fieldset>

      {value.nature && (
        <div className="space-y-4">
          {value.nature === "entreprise" && (
            <div>
              <p className="text-sm font-semibold text-ink">Forme juridique</p>
              <div className="mt-1.5">
                <Dropdown
                  variant="form"
                  label="Forme juridique"
                  placeholder="SARL, SA, Ets individuelle…"
                  value={value.orgType}
                  options={ENTREPRISE_FORMS}
                  onChange={(v) => onChange({ ...value, orgType: v })}
                />
              </div>
            </div>
          )}
          <div>
            <label htmlFor="basicsName" className="text-sm font-semibold text-ink">{nameLabel}</label>
            <input
              id="basicsName"
              maxLength={120}
              autoComplete="organization"
              value={value.name}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
              className={`${INPUT} mt-1.5`}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Siège : région</p>
              <div className="mt-1.5">
                <Dropdown
                  variant="form"
                  label="Région du siège"
                  placeholder="Choisir"
                  value={value.cityRegion}
                  options={REGIONS.map((r) => ({ value: r, label: r }))}
                  onChange={(v) => onChange({ ...value, cityRegion: v, city: "" })}
                />
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{value.cityRegion === "Conakry" ? "Siège : commune" : "Siège : ville"}</p>
              <div className={`mt-1.5 ${value.cityRegion ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!value.cityRegion}>
                <Dropdown
                  variant="form"
                  label={value.cityRegion === "Conakry" ? "Commune du siège" : "Ville du siège"}
                  placeholder={value.cityRegion ? "Choisir" : "Choisis d'abord la région"}
                  value={value.city}
                  options={cities.map((c) => ({ value: c, label: c }))}
                  onChange={(v) => onChange({ ...value, city: v })}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
