import type { OrganisationBasics, OrganisationForm } from "./api";

// Inscription (26/12/2026) : nature, forme OHADA pour une entreprise, nom et siège.
export function basicsProblem(b: OrganisationBasics): string | null {
  if (!b.nature) return "Choisis le type de ton organisation.";
  if (b.nature === "entreprise" && !b.orgType) return "Choisis la forme juridique de ton entreprise.";
  if (!b.name.trim()) return b.nature === "independant" ? "Indique le nom sous lequel tu travailles." : "Indique le nom de ton organisation.";
  if (!b.cityRegion || !b.city) return "Choisis la région, puis la ville du siège.";
  if (!b.certified) return "Coche la case pour certifier les informations de ton organisation.";
  return null;
}

// Mêmes règles que le serveur (workers/user/src/organisation.ts) : nom et statut toujours obligatoires ; pour le
// forfait Entreprise, aussi secteur, ville, taille, personne à facturer, RCCM, NIF, email professionnel et site web.
export function organisationProblem(org: OrganisationForm, forEntreprise: boolean): string | null {
  if (!org.name.trim()) return "Indique le nom de ton organisation.";
  if (!org.nature) return "Choisis le type de ton organisation.";
  if (org.nature === "entreprise" && !org.orgType) return "Choisis la forme juridique de ton entreprise.";
  if (org.cityRegion && !org.city) return "Choisis la ville du siège.";
  const rccm = org.registrationNumber.trim();
  if (rccm && (rccm.length < 6 || !/\d/.test(rccm))) return "Vérifie le numéro RCCM.";
  const nif = org.nif.replace(/[\s.-]/g, "");
  if (nif && !/^[A-Za-z0-9]{7,20}$/.test(nif)) return "Le NIF doit faire 7 à 20 lettres ou chiffres.";
  if (org.proEmail.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(org.proEmail.trim())) return "Vérifie l'email professionnel.";
  const year = org.foundedYear.trim();
  const thisYear = new Date().getFullYear();
  if (year && (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > thisYear)) return `L'année de création doit être entre 1900 et ${thisYear}.`;
  if (forEntreprise) {
    if (org.sectors.length === 0) return "Choisis au moins un secteur d'activité.";
    if (!org.cityRegion || !org.city) return "Choisis la région, puis la ville du siège.";
    if (!org.companySize) return "Indique le nombre d'employés.";
    if (!rccm) return "Le numéro RCCM est obligatoire pour le forfait Nimba.";
    if (!nif) return "Le NIF est obligatoire pour le forfait Nimba.";
    if (!org.proEmail.trim()) return "L'email professionnel est obligatoire pour le forfait Nimba.";
    if (!org.website.trim()) return "Le site web (ou une page Facebook ou LinkedIn) est obligatoire pour le forfait Nimba.";
    if (!org.billingName.trim()) return "Indique le nom de la personne à facturer.";
  }
  return null;
}

// Barre « Fiche complète à X % » de « Mon entreprise » (26/12/2026). Chaque élément pèse pareil ; la forme juridique
// ne compte que pour une entreprise, comme le RCCM et le NIF ; l'effectif ne compte pas pour un indépendant ; les réseaux
// sociaux sont facultatifs (29/12/2026 : le bandeau rouge doit toujours pouvoir disparaître). Le logo est compté à part par la page (il n'est pas dans le formulaire).
export function organisationCompletion(org: OrganisationForm, hasLogo: boolean): { percent: number; missing: string[] } {
  const items: [boolean, string][] = [
    [org.name.trim().length > 0, "le nom"],
    [org.nature !== "", "le type d'organisation"],
    ...(org.nature === "entreprise" ? ([[org.orgType !== "", "la forme juridique"]] as [boolean, string][]) : []),
    [org.sectors.length > 0, "les secteurs d'activité"],
    [org.city !== "", "le siège"],
    ...(org.nature !== "independant" ? ([[org.companySize !== "", "le nombre d'employés"]] as [boolean, string][]) : []),
    [org.foundedYear.trim() !== "", "l'année de création"],
    ...(org.nature === "entreprise"
      ? ([
          [org.registrationNumber.trim() !== "", "le RCCM"],
          [org.nif.trim() !== "", "le NIF"],
        ] as [boolean, string][])
      : []),
    [org.proEmail.trim() !== "", "l'email professionnel"],
    [org.website.trim() !== "", "le site web"],
    [hasLogo, "le logo"],
  ];
  const done = items.filter(([ok]) => ok).length;
  return { percent: Math.round((done / items.length) * 100), missing: items.filter(([ok]) => !ok).map(([, label]) => label) };
}
