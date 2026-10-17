import MultiDropdown from "./MultiDropdown";
import { MARKET_TYPES, REGIONS, SECTORS } from "../lib/profileOptions";

// Les trois questions de recherche du profil (secteurs, régions, types de marché), partagées par l'inscription
// (/profil) et Mon profil. Les titres reprennent le style de `Fieldset` (ProfilPage), sans l'importer : ProfilPage
// importe ce composant, un import dans l'autre sens créerait une boucle.
const ALL = "__all";

function Question({ legend, hint, children }: { legend: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-[15px] font-semibold text-ink">{legend}</legend>
      {hint && <p className="mt-0.5 text-[13px] text-ink-soft">{hint}</p>}
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

export default function ProfilePrefsFields({
  sectors,
  regions,
  allRegions,
  marketTypes,
  onSectors,
  onRegions,
  onMarketTypes,
}: {
  sectors: string[];
  regions: string[];
  allRegions: boolean;
  marketTypes: string[];
  onSectors: (values: string[]) => void;
  onRegions: (allRegions: boolean, regions: string[]) => void;
  onMarketTypes: (values: string[]) => void;
}) {
  return (
    <>
      <Question legend="Quels secteurs t'intéressent ?" hint="Tu peux en choisir plusieurs.">
        <MultiDropdown
          compact
          label="Tes secteurs"
          placeholder="Choisir mes secteurs"
          noun="secteurs"
          values={sectors}
          options={SECTORS.map((s) => ({ value: s, label: s }))}
          onChange={onSectors}
        />
      </Question>
      <Question legend="Dans quelles régions peux-tu travailler ?" hint="Les appels d'offres nationaux sont toujours inclus.">
        <MultiDropdown
          compact
          label="Tes régions"
          placeholder="Choisir mes régions"
          noun="régions"
          chosenWord="choisies"
          allValue={ALL}
          values={allRegions ? [ALL] : regions}
          options={[{ value: ALL, label: "Toute la Guinée" }, ...REGIONS.map((r) => ({ value: r, label: r }))]}
          onChange={(values) => (values.includes(ALL) ? onRegions(true, []) : onRegions(false, values))}
        />
      </Question>
      <Question legend="Quels types de marché vises-tu ?">
        <MultiDropdown
          compact
          label="Tes types de marché"
          placeholder="Choisir mes types de marché"
          noun="types"
          values={marketTypes}
          options={MARKET_TYPES}
          onChange={onMarketTypes}
        />
      </Question>
    </>
  );
}
