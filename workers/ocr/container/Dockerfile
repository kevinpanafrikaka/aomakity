# Lecture de texte (OCR) pour les PDF scannés et les annonces en images : PyMuPDF rend les pages (y compris les scans à couches
# CCITT + JPEG), Tesseract (français) lit le texte. Comparé à RapidOCR et Qwen2.5-VL le 30/09/2026 : plus rapide et meilleur sur les
# accents et les espaces (voir CLAUDE.md).
FROM python:3.12-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra \
 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir pymupdf pytesseract pillow openpyxl xlrd
ENV OMP_THREAD_LIMIT=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY server.py plan_rows.py ./
EXPOSE 8080
CMD ["python", "server.py"]
