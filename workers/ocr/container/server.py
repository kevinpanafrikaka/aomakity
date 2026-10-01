"""Petit service OCR (+ POST /plan-rows : plans de passation Excel/PDF → lignes) : POST /ocr-pdf?max=80 (corps = PDF) ou POST /ocr-image (corps = image) → JSON {pages:[{page, text, confidence, words, native}], total, skipped}.

Toutes les pages sont lues (01/10/2026 : l'ancienne limite de 3 pages venait du plan Workers Free et faisait manquer des dates limites
écrites en fin de document). Une page qui a une couche de texte est lue directement (instantané, confiance 100) ; seules les pages sans
texte passent par Tesseract. Les pages sont traitées dans l'ordre 1-3, puis les 3 dernières, puis le milieu, et un budget de temps
(BUDGET_S) évite qu'un très long scan dépasse le délai de l'appelant : les pages non lues sont listées dans `skipped`.

Une ligne n'est gardée que si la confiance moyenne de ses mots est >= LINE_MIN (tampons et en-têtes illisibles écartés), un mot
seulement s'il atteint WORD_MIN. `confidence` = confiance moyenne des mots gardés de la page (0-100) : le worker ocr s'en sert pour décider
s'il faut relire la page avec le modèle de vision (DeepSeek).
"""
import io
import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import fitz
import pytesseract
from PIL import Image

import plan_rows

LINE_MIN = 60
WORD_MIN = 30
DPI = 200
MIN_SIDE = 2000  # une image plus petite est agrandie (photos d'affiches)
MAX_PAGES = 80  # garde-fou contre un document démesuré
BUDGET_S = 170  # temps maximum de lecture d'un PDF (l'appelant attend 240 s)
NATIVE_MIN_CHARS = 60  # une page avec au moins ce texte est lue sans OCR


def read_image(image: Image.Image) -> dict:
    if max(image.size) < MIN_SIDE:
        scale = MIN_SIDE / max(image.size)
        image = image.resize((int(image.width * scale), int(image.height * scale)), Image.LANCZOS)
    data = pytesseract.image_to_data(image.convert("L"), lang="fra", config="--psm 3", output_type=pytesseract.Output.DICT)
    lines: dict = {}
    confs = []
    for i, word in enumerate(data["text"]):
        if not word.strip():
            continue
        conf = float(data["conf"][i])
        if conf < 0:
            continue
        confs.append(conf)
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append((word, conf))
    kept = []
    kept_confs = []
    for words in lines.values():
        if sum(c for _, c in words) / len(words) < LINE_MIN:
            continue
        good = [(w, c) for w, c in words if c >= WORD_MIN]
        kept.append(" ".join(w for w, _ in good))
        kept_confs.extend(c for _, c in good)
    return {
        "text": "\n".join(kept),
        # Confiance des mots GARDÉS : les lignes illisibles (tampons, texte chinois des annonces bilingues) ne la font pas baisser.
        "confidence": round(sum(kept_confs) / len(kept_confs), 1) if kept_confs else 0.0,
        "words": len(kept_confs),
        "rawConfidence": round(sum(confs) / len(confs), 1) if confs else 0.0,
    }


def page_order(count: int) -> list:
    """1-3, puis les 3 dernières (modalités de dépôt), puis le milieu."""
    head = list(range(min(3, count)))
    tail = [i for i in range(max(0, count - 3), count) if i not in head]
    rest = [i for i in range(count) if i not in head and i not in tail]
    return head + tail + rest


def read_pdf(body: bytes, max_pages: int) -> dict:
    doc = fitz.open(stream=body, filetype="pdf")
    total = len(doc)
    limit = min(total, max_pages)
    started = time.monotonic()
    pages = []
    skipped = list(range(limit, total))
    for position, index in enumerate(i for i in page_order(total) if i < limit):
        native = doc[index].get_text().strip()
        if len(native) >= NATIVE_MIN_CHARS:
            pages.append({"page": index + 1, "text": native, "confidence": 100.0, "words": len(native.split()), "rawConfidence": 100.0, "native": True})
            continue
        if time.monotonic() - started > BUDGET_S:
            skipped.append(index)
            continue
        pix = doc[index].get_pixmap(dpi=DPI, colorspace=fitz.csGRAY)
        image = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        pages.append({"page": index + 1, **read_image(image), "native": False})
    pages.sort(key=lambda p: p["page"])
    return {"pages": pages, "total": total, "skipped": sorted(i + 1 for i in skipped)}


_EMBEDDER = None


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Vecteurs de 384 dimensions (paraphrase-multilingual-MiniLM-L12-v2, modèle cuit dans l'image), normalisés."""
    global _EMBEDDER
    if _EMBEDDER is None:
        from fastembed import TextEmbedding

        _EMBEDDER = TextEmbedding("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2", cache_dir="/app/models")
    out = []
    for vector in _EMBEDDER.embed([t[:1500] for t in texts]):
        norm = sum(float(x) ** 2 for x in vector) ** 0.5 or 1.0
        out.append([round(float(x) / norm, 6) for x in vector])  # normalisés : le produit scalaire = la similarité cosinus
    return out


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {"ok": False})

    def do_POST(self) -> None:
        url = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length)
        try:
            if url.path == "/ocr-pdf":
                limit = int(parse_qs(url.query).get("max", [str(MAX_PAGES)])[0])
                self._send(200, {"ok": True, **read_pdf(body, max(1, min(limit, MAX_PAGES)))})
            elif url.path == "/plan-rows":
                # Plan de passation (xlsx, xls ou PDF à tableaux) → lignes structurées, sans IA (voir plan_rows.py).
                self._send(200, {"ok": True, **plan_rows.read_plan(body)})
            elif url.path == "/embed":
                texts = json.loads(body)["texts"][:64]
                self._send(200, {"ok": True, "vectors": embed_texts(texts)})
            elif url.path == "/ocr-image":
                self._send(200, {"ok": True, "pages": [{"page": 1, **read_image(Image.open(io.BytesIO(body))), "native": False}]})
            else:
                self._send(404, {"ok": False})
        except Exception as error:  # noqa: BLE001 — le worker retombe sur l'ancien chemin
            self._send(500, {"ok": False, "error": str(error)[:300]})

    def log_message(self, *_args) -> None:
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
