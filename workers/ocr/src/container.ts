import { Container } from "@cloudflare/containers";

// Conteneur OCR (Tesseract + PyMuPDF, voir ../container). Se rendort après 30 secondes sans appel (réduit le 02/10/2026 : la mémoire réservée est facturée tant qu'il est éveillé) : il n'est facturé que pendant l'usage.
export class OcrContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "30s";
}
