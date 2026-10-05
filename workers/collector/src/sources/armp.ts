import { fetchJson } from "../crawler";
import { enqueueRawItem, isAlreadyCollected } from "../enqueue";
import type { Env, Source } from "../types";

// ARMP utilise le plugin WordPress "WP File Download" (WPFD). Chaque AO est un fichier
// exposé via l'endpoint interne admin-ajax.php du plugin, qui renvoie du JSON structuré
// plutôt que du HTML à parser — vérifié le 23 sept. 2026 en inspectant le vrai trafic
// réseau du site (onglet Réseau, clic sur la pagination "page 2").
//
// id=38/rootcat=38 = catégorie "appels-doffres", censée être une catégorie racine agrégeant les
// sous-catégories (travaux=49, fournitures=50, plans-de-passation=53, prestation-intellectuelle=60,
// avis-dattribution-de-marche=47...). Ça a marché jusqu'au 21/05/2026 (dernier avis récupéré via id=38),
// puis plus rien de nouveau n'y est jamais apparu alors qu'ARMP a continué à publier — vérifié le
// 05/10/2026 : chaque sous-catégorie interrogée directement contient des avis jusqu'à fin septembre 2026.
// On interroge donc chaque sous-catégorie séparément (id=rootcat=<sous-catégorie>) plutôt que de faire
// confiance à l'agrégation de la racine, qui semble s'être arrêtée côté ARMP sans qu'on puisse savoir pourquoi.
const ADMIN_AJAX_URL = "https://armpguinee.org/wp-admin/admin-ajax.php";
const CATEGORY_IDS = ["47", "49", "50", "53", "60"];
const PAGE_LIMIT = 10;
// Plafond de sécurité pour le tout premier run d'une catégorie (base vide, rien à dédupliquer) — évite
// une pagination sans fin. 10 pages × 10 = 100 avis les plus récents par sous-catégorie.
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

function buildUrl(categoryId: string, page: number): string {
  const params = new URLSearchParams({
    juwpfisadmin: "false",
    action: "wpfd",
    task: "files.display",
    view: "files",
    id: categoryId,
    rootcat: categoryId,
    page: String(page),
    orderCol: "created_time",
    orderDir: "desc",
    page_limit: String(PAGE_LIMIT),
  });
  return `${ADMIN_AJAX_URL}?${params.toString()}`;
}

async function collectCategory(env: Env, source: Source, categoryId: string): Promise<void> {
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data = await fetchJson<WpfdResponse>(buildUrl(categoryId, page));
    const files = data.files ?? [];
    if (files.length === 0) return;

    for (const file of files) {
      const itemId = String(file.ID);
      if (await isAlreadyCollected(env, source.id, itemId)) {
        // Triée par date décroissante : tout le reste de cette sous-catégorie est déjà connu aussi.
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

export async function collectArmp(env: Env, source: Source): Promise<void> {
  for (const categoryId of CATEGORY_IDS) {
    await collectCategory(env, source, categoryId);
  }
}
