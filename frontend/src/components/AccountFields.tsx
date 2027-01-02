import Dropdown from "./app/Dropdown";
import PhoneField from "./PhoneField";
import ProfilePrefsFields from "./ProfilePrefsFields";
import { INPUT_CLASS } from "./OrganisationFields";
import { JOB_ROLES, REGIONS } from "../lib/profileOptions";
import { phoneProblem } from "../lib/phone";
import type { MyProfile } from "../lib/api";

// Les deux cartes de la page Organisation venues de l'ancienne page « Mon profil » (02/01/2027, accord de Kevin) : le
// responsable du compte, et ce que l'entreprise cherche.
export interface AccountForm {
  firstName: string;
  lastName: string;
  jobRole: string;
  whatsappNumber: string;
  sectors: string[];
  regions: string[];
  allRegions: boolean;
  marketTypes: string[];
}

export const EMPTY_ACCOUNT: AccountForm = { firstName: "", lastName: "", jobRole: "", whatsappNumber: "", sectors: [], regions: [], allRegions: false, marketTypes: [] };

export function accountOf(me: MyProfile): AccountForm {
  return {
    firstName: me.fullFirstName ?? "",
    lastName: me.lastName ?? "",
    jobRole: me.jobRole,
    whatsappNumber: me.whatsappNumber,
    sectors: me.sectors,
    regions: me.regions,
    allRegions: me.regions.length >= REGIONS.length,
    marketTypes: me.marketTypes,
  };
}

export function accountProblem(form: AccountForm, section: "person" | "prefs"): string | null {
  if (section === "person") {
    if (!form.firstName.trim() || !form.lastName.trim()) return "Ton prénom et ton nom sont nécessaires.";
    if (!form.jobRole) return "Choisis ta fonction.";
    const phone = phoneProblem(form.whatsappNumber);
    return phone ? `Numéro WhatsApp : ${phone}` : null;
  }
  if (form.sectors.length === 0) return "Choisis au moins un secteur.";
  if (!form.allRegions && form.regions.length === 0) return "Choisis au moins une région ou « Toute la Guinée ».";
  if (form.marketTypes.length === 0) return "Choisis au moins un type de marché.";
  return null;
}

export default function AccountFields({ section, form, onChange }: { section: "person" | "prefs"; form: AccountForm; onChange: (form: AccountForm) => void }) {
  const update = (values: Partial<AccountForm>) => onChange({ ...form, ...values });
  if (section === "prefs") {
    return (
      <div className="space-y-6">
        <ProfilePrefsFields
          sectors={form.sectors}
          regions={form.regions}
          allRegions={form.allRegions}
          marketTypes={form.marketTypes}
          onSectors={(sectors) => update({ sectors })}
          onRegions={(allRegions, regions) => update({ allRegions, regions })}
          onMarketTypes={(marketTypes) => update({ marketTypes })}
        />
      </div>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="firstName" className="text-sm font-semibold text-ink">Prénom</label>
        <input id="firstName" autoComplete="given-name" maxLength={60} value={form.firstName} onChange={(e) => update({ firstName: e.target.value })} className={`${INPUT_CLASS} mt-1.5`} />
      </div>
      <div>
        <label htmlFor="lastName" className="text-sm font-semibold text-ink">Nom</label>
        <input id="lastName" autoComplete="family-name" maxLength={60} value={form.lastName} onChange={(e) => update({ lastName: e.target.value })} className={`${INPUT_CLASS} mt-1.5`} />
      </div>
      <div className="min-w-0">
        <p className="mb-1.5 text-sm font-semibold text-ink">Fonction</p>
        <Dropdown variant="form" label="Fonction" placeholder="Choisir une fonction" value={form.jobRole} options={JOB_ROLES} onChange={(jobRole) => update({ jobRole })} />
      </div>
      <div className="min-w-0">
        <PhoneField value={form.whatsappNumber} onChange={(whatsappNumber) => update({ whatsappNumber })} />
      </div>
    </div>
  );
}
