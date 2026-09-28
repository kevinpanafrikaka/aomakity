import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// O'boulot expose sa base Supabase directement via l'API REST PostgREST — clé "anon"
// trouvée dans le bundle JS public du site (conçue pour être exposée côté client, protégée
// par Row Level Security côté serveur, donc pas une clé secrète). Vérifié le 25/09/2026 :
// la table s'appelle "offres" (révélé par le message d'erreur PostgREST quand on tapait à
// côté). Découverte notable : tous les échantillons testés avaient source="digijobguinee"
// — O'boulot agrège apparemment le contenu de DigiJob, donc cette source couvre
// probablement DigiJob au passage (écartée plus tôt pour faible volume propre).
const SUPABASE_URL = "https://vxbevsyvxobyvxncxmhr.supabase.co";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ4YmV2c3l2eG9ieXZ4bmN4bWhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4ODIyNDIsImV4cCI6MjA5NzQ1ODI0Mn0.IqPAlW1WCRm7L06GsmHP07G7SL4nG7Ni65WpB2ThcLE";
const PAGE_SIZE = 20;
const MAX_PAGES = 10;

interface OffreRow {
  id: string;
  [key: string]: unknown;
}

function buildUrl(offset: number): string {
  const params = new URLSearchParams({
    type: "eq.appel_offres",
    est_actif: "eq.true",
    order: "created_at.desc",
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  return `${SUPABASE_URL}/rest/v1/offres?${params.toString()}`;
}

export async function collectOboulot(env: Env, source: Source): Promise<void> {
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows = await fetchJson<OffreRow[]>(buildUrl(page * PAGE_SIZE), {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
    });
    if (rows.length === 0) return;

    for (const row of rows) {
      if (await isAlreadyCollected(env, source.id, row.id)) {
        return; // trié du plus récent au plus ancien (created_at.desc) — le reste est déjà connu
      }
      await enqueueRawItem(env, source.id, source.name, row.id, "json", JSON.stringify(row), "application/json", `${SUPABASE_URL}/offres/${row.id}`);
    }
  }
}
