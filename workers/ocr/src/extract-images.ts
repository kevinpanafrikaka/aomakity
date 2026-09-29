// Un PDF scanné est, page par page, une photo déjà encodée en JPEG (filtre /DCTDecode) posée dans le
// document : on peut donc en extraire les octets tels quels, sans rien dessiner. Contrairement au rendu
// par navigateur (Browser Rendering : 10 min/jour et 1 navigateur / 20 s en plan Free), c'est de la simple
// lecture d'octets. Constaté le 29/09/2026 sur 7 PDF scannés réels d'ARMP et JAO Guinée : 0 police, une
// image DCTDecode par page. Les PDF dont les images sont d'un autre type (CCITT, JBIG2, JPX) ou rangées
// dans des flux compressés ne donnent rien ici : process-tender.ts retombe alors sur le navigateur.
const MIN_IMAGE_BYTES = 5000; // écarte logos, tampons et masques
// Une vraie page scannée pèse plusieurs centaines de Ko ; les bandeaux d'en-tête et petits logos (ex. 41 Ko,
// 1098x128 px) prendraient sinon la place des pages utiles. Si aucune image n'atteint ce seuil, on garde la plus grosse.
const PAGE_MIN_BYTES = 60_000;
// Les premières pages sont au début du fichier : inutile de décoder un PDF de 12 Mo en entier (320 ms de calcul
// mesurés) pour n'en lire que 3 images.
const SCAN_WINDOW_BYTES = 4 * 1024 * 1024;
const CANDIDATES = 8;

export function extractEmbeddedJpegs(pdf: ArrayBuffer, max: number): Uint8Array[] {
  const bytes = new Uint8Array(pdf, 0, Math.min(pdf.byteLength, SCAN_WINDOW_BYTES));
  // "latin1" donne exactement un caractère par octet : les positions trouvées avec indexOf (natif,
  // rapide) sont donc directement des positions dans `bytes`, sans boucle octet par octet en JS.
  const text = new TextDecoder("latin1").decode(bytes);
  const images: Uint8Array[] = [];
  let from = 0;

  while (images.length < CANDIDATES) {
    const dct = text.indexOf("/DCTDecode", from);
    if (dct === -1) break;

    const streamKeyword = text.indexOf("stream", dct);
    if (streamKeyword === -1) break;
    let start = streamKeyword + "stream".length;
    if (text[start] === "\r") start++;
    if (text[start] === "\n") start++;

    const end = text.indexOf("endstream", start);
    if (end === -1) break;
    from = end;

    // Un JPEG commence par FF D8.
    if (bytes[start] !== 0xff || bytes[start + 1] !== 0xd8) continue;
    const jpeg = bytes.subarray(start, end);
    if (jpeg.length < MIN_IMAGE_BYTES) continue;
    images.push(jpeg);
  }

  const pages = images.filter((image) => image.length >= PAGE_MIN_BYTES);
  if (pages.length > 0) return pages.slice(0, max);
  // Aucune vraie page reconnue : mieux vaut lire la plus grosse image que rien.
  return images.length > 0 ? [images.reduce((a, b) => (b.length > a.length ? b : a))] : [];
}
