import { Container } from "@cloudflare/containers";

// Conteneur Gemma 4 E4B (voir ../container). Se rendort après 45 s sans appel : 12 Gio de mémoire réservés, facturés tant qu'il est éveillé.
export class SummaryContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "45s";
}
