// Dupliqué depuis enrichment/src/ai-gateway-client.ts (mêmes valeurs, voir son commentaire
// pour le contexte) — même principe que les autres petites constantes dupliquées entre
// workers dans ce projet plutôt qu'un package partagé (ex: ACCESS_TOKEN_COOKIE).
const SECTORS = [
  "BTP & Construction",
  "Fournitures & Équipements",
  "Services & Conseil",
  "Santé",
  "Éducation & Formation",
  "Agriculture & Environnement",
  "Énergie & Mines",
  "Transport & Logistique",
  "Télécoms & Numérique",
  "Finance & Banque",
  "Administration publique & Gouvernance",
  "ONG & Coopération internationale",
  "Autre",
];

const REGIONS = ["Conakry", "Boké", "Kindia", "Mamou", "Labé", "Faranah", "Kankan", "Nzérékoré"];

// Nature du marché — même liste que enrichment/src/ai-gateway-client.ts (PROCUREMENT_TYPES).
const PROCUREMENT_TYPES = ["Fournitures", "Travaux", "Services", "Consultance"];

export function listProcurementTypes(): Response {
  return Response.json({ ok: true, procurementTypes: PROCUREMENT_TYPES });
}

export function listSectors(): Response {
  return Response.json({ ok: true, sectors: SECTORS });
}

export function listRegions(): Response {
  return Response.json({ ok: true, regions: REGIONS });
}
