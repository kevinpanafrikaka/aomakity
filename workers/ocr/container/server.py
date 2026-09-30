"""Petit service OCR : POST /ocr-pdf?max=3 (corps = PDF) ou POST /ocr-image (corps = image) → JSON {pages:[{text, confidence, words}]}.

Une ligne n'est gardée que si la confiance moyenne de ses mots est >= LINE_MIN (tampons et en-têtes illisibles écartés), un mot
seulement s'il atteint WORD_MIN. `confidence` = confiance moyenne des mots gardés de la page (0-100) : le worker ocr s'en sert pour décider
s'il faut relire la page avec le modèle de vision (DeepSeek).
"""
import io
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import fitz
import pytesseract
from PIL import Image

LINE_MIN = 60
WORD_MIN = 30
DPI = 200
MIN_SIDE = 2000  # une image plus petite est agrandie (photos d'affiches)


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


def read_pdf(body: bytes, max_pages: int) -> list:
    doc = fitz.open(stream=body, filetype="pdf")
    pages = []
    for index in range(min(len(doc), max_pages)):
        pix = doc[index].get_pixmap(dpi=DPI, colorspace=fitz.csGRAY)
        image = Image.frombytes("L", (pix.width, pix.height), pix.samples)
        pages.append(read_image(image))
    return pages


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
                limit = int(parse_qs(url.query).get("max", ["3"])[0])
                self._send(200, {"ok": True, "pages": read_pdf(body, max(1, min(limit, 6)))})
            elif url.path == "/ocr-image":
                self._send(200, {"ok": True, "pages": [read_image(Image.open(io.BytesIO(body)))]})
            else:
                self._send(404, {"ok": False})
        except Exception as error:  # noqa: BLE001 — le worker retombe sur l'ancien chemin
            self._send(500, {"ok": False, "error": str(error)[:300]})

    def log_message(self, *_args) -> None:
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
