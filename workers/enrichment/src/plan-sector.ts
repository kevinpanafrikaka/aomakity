// Secteur déduit de l'intitulé d'un marché par mots-clés (copie de collector/src/sources/telemo-plan.ts : les workers ne partagent pas de code).
const RULES: Array<[string, RegExp]> = [
  ["Services & Conseil", /\b(etude|consultant|consultance|assistance technique|supervision|controle et surveillance|evaluation|audit|conseil|recrutement)/],
  ["Éducation & Formation", /\b(formation|ecole|scolaire|educat|manuel|enseign|universit|alphabet|atelier de renforcement)/],
  ["BTP & Construction", /\b(travaux|construction|rehabilitation|renovation|route|batiment|pont\b|forage|assainissement|voirie|genie civil|amenagement|bitume|terrassement)/],
  ["Santé", /\b(medic|pharma|sante|hopital|sanitaire|vaccin|reactif|laborat|chirurg|dentaire|hygiene)/],
  ["Énergie & Mines", /\b(energie|electri|solaire|minier|mine\b|mines\b|groupe electrogene|carburant|hydro|lubrifiant|transformateur)/],
  ["Télécoms & Numérique", /\b(informatique|ordinateur|logiciel|reseau|numerique|telecom|internet|serveur|imprimante|systeme d.information|site web|photocopieur|onduleur|scanner)/],
  ["Transport & Logistique", /\b(vehicule|transport|bus\b|camion|moto|pick.?up|4x4|logistique|fret|maritime|navire|aerien|pneu|vedette)/],
  ["Agriculture & Environnement", /\b(agricol|semence|engrais|peche|elevage|environnement|foret|riz\b|irrigation|tracteur|vivrier)/],
  ["Finance & Banque", /\b(assurance|bancaire|comptab|financier)/],
  ["Administration publique & Gouvernance", /\b(gouvernance|election|justice|securite|statistique|recensement|legislat|protocole|uniforme)/],
  ["Fournitures & Équipements", /\b(fourniture|acquisition|achat|materiel|mobilier|equipement|bureau|consommable|papeterie|imprime|cartouche|climatiseur)/],
];

export function guessSector(title: string): string | null {
  const t = title.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  for (const [sector, re] of RULES) if (re.test(t)) return sector;
  return null;
}

