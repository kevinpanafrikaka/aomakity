import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// ARMP utilise le plugin WordPress "WP File Download" (WPFD). Chaque AO est un fichier
// exposé via l'endpoint interne admin-ajax.php du plugin, qui renvoie du JSON structuré
// plutôt que du HTML à parser — vérifié le 23 sept. 2026 en inspectant le vrai trafic
// réseau du site (onglet Réseau, clic sur la pagination "page 2").
//
// id=38/rootcat=38 = catégorie "appels-doffres", qui est en fait une catégorie racine
// agrégeant les sous-catégories (travaux=49, fournitures=50, plans-de-passation=53,
// prestation-intellectuelle=60, avis-dattribution-de-marche=47...) — une seule requête
// couvre donc déjà tout le catalogue ARMP.
const ADMIN_AJAX_URL = "https://armpguinee.org/wp-admin/admin-ajax.php";
const CATEGORY_ID = "38";
const PAGE_LIMIT = 10;
// Plafond de sécurité pour le tout premier run (base vide, rien à dédupliquer) — évite
// une pagination sans fin. 10 pages × 10 = 100 AO les plus récents. Le vrai catalogue
// ARMP fait ~260 documents (26 pages) au 23 sept. 2026 ; au-delà de ce plafond, les AO
// plus anciens ne sont pas repris (accepté : peu utile pour un AO probablement déjà clos).
const MAX_PAGES = 10;

interface WpfdFile {
  ID: number;
  post_title: string;
  description: string;
  ext: string;
  size: number;
  created_time: string;
  catname: string;
  cattitle: string;
  catid: string;
  linkdownload: string;
  viewerlink: string;
}

interface WpfdResponse {
  files: WpfdFile[];
}

function buildUrl(page: number): string {
  const params = new URLSearchParams({
    juwpfisadmin: "false",
    action: "wpfd",
    task: "files.display",
    view: "files",
    id: CATEGORY_ID,
    rootcat: CATEGORY_ID,
    page: String(page),
    orderCol: "created_time",
    orderDir: "desc",
    page_limit: String(PAGE_LIMIT),
  });
  return `${ADMIN_AJAX_URL}?${params.toString()}`;
}

export async function collectArmp(env: Env, source: Source): Promise<void> {
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await fetchJson<WpfdResponse>(buildUrl(page));
    const files = data.files ?? [];
    if (files.length === 0) return;

    for (const file of files) {
      const itemId = String(file.ID);
      if (await isAlreadyCollected(env, source.id, itemId)) {
        // Triée par date décroissante : tout le reste de la liste est déjà connu aussi.
        return;
      }
      await enqueueRawItem(
        env,
        source.id,
        source.name,
        itemId,
        "json",
        JSON.stringify(file),
        "application/json",
        file.linkdownload
      );
    }
  }
}
