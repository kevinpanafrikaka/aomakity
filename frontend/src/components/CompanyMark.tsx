import type { MyProfile } from "../lib/api";

// Image du compte, partout dans l'app : le logo de l'entreprise, sinon ses initiales. Jamais la photo d'une personne (« un
// compte = une entreprise », accord de Kevin, 02/01/2027).
export default function CompanyMark({ me, small = false }: { me: MyProfile; small?: boolean }) {
  const size = small ? "h-7 w-7" : "h-10 w-10";
  if (me.companyLogoUrl) return <img src={me.companyLogoUrl} alt="" className={`${size} max-w-none shrink-0 rounded-full border border-line bg-[#ffffff] object-cover`} />;
  const initials = (me.companyName ?? me.firstName ?? "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
  return <span aria-hidden="true" className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-[#16211a] font-bold text-[#ffffff] dark:bg-[#3a4d3f] ${small ? "text-[10px]" : "text-xs"}`}>{initials}</span>;
}
