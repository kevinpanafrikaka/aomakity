import type { OrganisationForm } from "./api";

// Mêmes règles que le serveur (workers/user/src/organisation.ts) : nom et statut toujours obligatoires ; pour le
// forfait Entreprise, aussi secteur, ville, taille, personne à facturer, RCCM, NIF, email professionnel et site web.
export function organisationProblem(org: OrganisationForm, forEntreprise: boolean): string | null {
  if (!org.name.trim()) return "Indique le nom de ton organisation.";
  if (!org.orgType) return "Choisis le statut (forme juridique) de ton organisation.";
  if (org.cityRegion && !org.city) return "Choisis la ville du siège.";
  const rccm = org.registrationNumber.trim();
  if (rccm && (rccm.length < 6 || !/\d/.test(rccm))) return "Vérifie le numéro RCCM.";
  const nif = org.nif.replace(/[\s.-]/g, "");
  if (nif && !/^[A-Za-z0-9]{7,20}$/.test(nif)) return "Le NIF doit faire 7 à 20 lettres ou chiffres.";
  if (org.proEmail.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(org.proEmail.trim())) return "Vérifie l'email professionnel.";
  if (forEntreprise) {
    if (org.sectors.length === 0) return "Choisis au moins un secteur d'activité.";
    if (!org.cityRegion || !org.city) return "Choisis la région, puis la ville du siège.";
    if (!org.companySize) return "Indique le nombre d'employés.";
    if (!rccm) return "Le numéro RCCM est obligatoire pour le forfait Entreprise.";
    if (!nif) return "Le NIF est obligatoire pour le forfait Entreprise.";
    if (!org.proEmail.trim()) return "L'email professionnel est obligatoire pour le forfait Entreprise.";
    if (!org.website.trim()) return "Le site web (ou une page Facebook ou LinkedIn) est obligatoire pour le forfait Entreprise.";
    if (!org.billingName.trim()) return "Indique le nom de la personne à facturer.";
  }
  return null;
}
