// Un PDF scanné est, page par page, une photo déjà encodée en JPEG (filtre /DCTDecode) posée dans le
// document : on peut donc en extraire les octets tels quels, sans rien dessiner. Contrairement au rendu
// par navigateur (Browser Rendering : 10 min/jour et 1 navigateur / 20 s en plan Free), c'est de la simple
// lecture d'octets. Constaté le 29/09/2026 sur 7 PDF scannés réels d'ARMP et JAO Guinée : 0 police, une
// image DCTDecode par page. Les PDF dont les images sont d'un autre type (CCITT, JBIG2, JPX) ou rangées
// dans des flux compressés autrement ne donnent rien ici : process-tender.ts retombe alors sur le navigateur.
const MIN_IMAGE_BYTES = 5000; // écarte logos, tampons et masques
// Une vraie page scannée pèse plusieurs centaines de Ko ; les bandeaux d'en-tête et petits logos (ex. 41 Ko,
// 1098x128 px) prendraient sinon la place des pages utiles. Si aucune image n'atteint ce seuil, on garde la plus grosse.
const PAGE_MIN_BYTES = 60_000;
// Les premières pages sont au début du fichier : inutile de décoder un PDF de 12 Mo en entier (320 ms de calcul
// mesurés) pour n'en lire que 3 images.
const SCAN_WINDOW_BYTES = 4 * 1024 * 1024;
const CANDIDATES = 8;

// Certains PDF (ex. JAO Guinée) empilent /Filter [/FlateDecode /DCTDecode] : le JPEG est alors enveloppé
// dans un flux zlib (octets 78 xx) qu'il faut d'abord décompresser.
async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  // Le retour à la ligne avant "endstream" (1 ou 2 octets) n'appartient pas au flux : DecompressionStream le
  // refuse ("trailing junk"). On essaie tel quel, puis sans 1 puis 2 octets (l'octet final peut valoir 0x0a).
  for (const trim of [0, 1, 2]) {
    try {
      const stream = new Blob([data.subarray(0, data.length - trim)]).stream().pipeThrough(new DecompressionStream("deflate"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      // on essaie la coupe suivante
    }
  }
  return null;
}

export async function extractEmbeddedJpegs(pdf: ArrayBuffer, max: number): Promise<Uint8Array[]> {
  const bytes = new Uint8Array(pdf, 0, Math.min(pdf.byteLength, SCAN_WINDOW_BYTES));
  // "latin1" donne exactement un caractère par octet : les positions trouvées avec indexOf (natif,
  // rapide) sont donc directement des positions dans `bytes`, sans boucle octet par octet en JS.
  const text = new TextDecoder("latin1").decode(bytes);
  // Scan à plusieurs couches (ex. JAO Guinée) : le texte noir et blanc est dans une image CCITT et le JPEG n'est
  // que le fond couleur (cadres, tampons). Lire ce JPEG seul ne donnerait rien d'utile : on laisse le rendu
  // par navigateur reconstituer la page complète.
  if (text.includes("/CCITTFaxDecode") || text.includes("/JBIG2Decode")) return [];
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

    let jpeg: Uint8Array | null = bytes.subarray(start, end);
    if (jpeg.length < MIN_IMAGE_BYTES) continue;
    // Flux zlib (0x78) devant le JPEG : /FlateDecode déclaré avant /DCTDecode dans le dictionnaire.
    if (jpeg[0] === 0x78 && text.slice(Math.max(0, dct - 200), dct).includes("/FlateDecode")) {
      jpeg = await inflate(jpeg);
    }
    // Un JPEG commence par FF D8.
    if (!jpeg || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg.length < MIN_IMAGE_BYTES) continue;
    images.push(jpeg);
  }

  const pages = images.filter((image) => image.length >= PAGE_MIN_BYTES);
  if (pages.length > 0) return pages.slice(0, max);
  // Aucune vraie page reconnue : mieux vaut lire la plus grosse image que rien.
  return images.length > 0 ? [images.reduce((a, b) => (b.length > a.length ? b : a))] : [];
}
