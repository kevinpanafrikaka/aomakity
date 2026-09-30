import { Container } from "@cloudflare/containers";

// Conteneur OCR (Tesseract + PyMuPDF, voir ../container). Se rendort après 2 minutes sans appel : il n'est facturé que pendant l'usage.
export class OcrContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "2m";
}
