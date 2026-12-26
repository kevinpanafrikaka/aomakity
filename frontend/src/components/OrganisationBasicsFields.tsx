import type { OrganisationBasics } from "../lib/api";
import { CITIES, ENTREPRISE_FORMS, NATURES, REGIONS } from "../lib/profileOptions";
import Dropdown from "./app/Dropdown";

// « Ton organisation » de l'inscription (26/12/2026, décision de Kevin : « un compte = une entreprise ») :
// nature, forme OHADA (entreprise seulement), nom et siège. Le reste (RCCM, NIF, effectif…) se remplit plus tard
// dans « Mon entreprise ». Mêmes règles que le serveur (workers/user/src/organisation.ts, parseBasics).

const INPUT =
  "w-full rounded-md border border-line bg-white px-4 py-3 text-[15px] text-ink outline-none transition-shadow placeholder:text-ink-soft/60 focus:border-lime focus:ring-4 focus:ring-lime/20 disabled:opacity-50";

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
        <legend className="text-sm font-semibold text-ink">Tu représentes…</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {NATURES.map((o) => {
            const on = value.nature === o.value;
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => chooseNature(o.value)}
                className={`min-h-11 cursor-pointer rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  on ? "border-lime bg-lime/10 shadow-[0_0_0_1px_var(--color-lime)]" : "border-line bg-white hover:border-lime/60"
                }`}
              >
                <span className="block text-[15px] font-semibold text-ink">{o.label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-soft">{o.hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {value.nature === "entreprise" && (
        <div>
          <p className="text-sm font-semibold text-ink">Forme juridique (OHADA)</p>
          <div className="mt-1.5">
            <Dropdown
              variant="form"
              label="Forme juridique"
              placeholder="Choisir la forme juridique"
              value={value.orgType}
              options={ENTREPRISE_FORMS}
              onChange={(v) => onChange({ ...value, orgType: v })}
            />
          </div>
        </div>
      )}

      {value.nature && (
        <>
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
              <label htmlFor="basicsRegion" className="text-sm font-semibold text-ink">Région du siège</label>
              <select
                id="basicsRegion"
                value={value.cityRegion}
                onChange={(e) => onChange({ ...value, cityRegion: e.target.value, city: "" })}
                className={`${INPUT} mt-1.5`}
              >
                <option value="">Choisir</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="basicsCity" className="text-sm font-semibold text-ink">
                {value.cityRegion === "Conakry" ? "Commune du siège" : "Ville du siège"}
              </label>
              <select
                id="basicsCity"
                value={value.city}
                disabled={!value.cityRegion}
                onChange={(e) => onChange({ ...value, city: e.target.value })}
                className={`${INPUT} mt-1.5`}
              >
                <option value="">Choisir</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
