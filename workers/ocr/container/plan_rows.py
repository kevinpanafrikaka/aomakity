"""Lecture des plans de passation (PPM) publiés par l'ARMP : classeurs Excel (.xlsx / .xls, souvent déguisés en PDF) et tableaux de PDF.

Le modèle de la DGCMP est le même partout : une feuille par catégorie (Fournitures, Travaux, Prestations intellectuelles, Cotation...), un en-tête
« Numéro | Intitulé du projet/marché | Montant budget GNF | ... | Méthodes de passation | ... | Date limite dépôt offres | ... », puis une ligne
« Prévisions » et une ligne « Réalisations » par marché. On lit TOUTES les lignes (aucune IA, aucune limite à 30 lignes).
"""
import datetime
import io
import re

import fitz
import openpyxl
import xlrd


def norm(value) -> str:
    return re.sub(r"\s+", " ", str(value if value is not None else "")).strip().lower()


def sheets_of(body: bytes) -> list:
    """[(nom_feuille, lignes)] pour un classeur xlsx, xls ou un PDF contenant des tableaux."""
    if body[:2] == b"PK":  # xlsx = archive zip
        wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
        return [(ws.title, [list(r) for r in ws.iter_rows(values_only=True)]) for ws in wb.worksheets]
    if body[:4] == b"\xd0\xcf\x11\xe0":  # xls = OLE2
        wb = xlrd.open_workbook(file_contents=body)
        out = []
        for s in wb.sheets():
            rows = []
            for i in range(s.nrows):
                row = []
                for c in s.row(i):
                    if c.ctype == xlrd.XL_CELL_DATE:
                        try:
                            row.append(xlrd.xldate.xldate_as_datetime(c.value, wb.datemode))
                        except Exception:  # noqa: BLE001
                            row.append(c.value)
                    else:
                        row.append(c.value if c.value != "" else None)
                rows.append(row)
            out.append((s.name, rows))
        return out
    doc = fitz.open(stream=body, filetype="pdf")
    out = []
    for index, page in enumerate(doc):
        try:
            for table in page.find_tables().tables:
                out.append((f"page {index + 1}", [list(r) for r in table.extract()]))
        except Exception:  # noqa: BLE001
            continue
    return out


def category_of(sheet: str):
    s = norm(sheet)
    if "prest" in s and ("intel" in s or "conseil" in s):
        return "Consultance"
    if "travaux" in s:
        return "Travaux"
    if "fourniture" in s:
        return "Fournitures"
    if "courant" in s or "service" in s:
        return "Services"
    return None


def to_date(value):
    if isinstance(value, datetime.datetime):
        return value.date().isoformat() if 2020 <= value.year <= 2031 else None
    if isinstance(value, datetime.date):
        return value.isoformat() if 2020 <= value.year <= 2031 else None
    m = re.search(r"(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)", str(value or ""))
    if m:
        try:
            return datetime.date(int(m.group(3)), int(m.group(2)), int(m.group(1))).isoformat()
        except ValueError:
            return None
    return None


def to_amount(value):
    if isinstance(value, (int, float)):
        return int(value) if value and 0 < value < 1e13 else None
    text = str(value or "").replace("\xa0", " ")
    if re.search(r"[a-zA-Z]{2,}", re.sub(r"gnf|fg|eur|usd", "", text, flags=re.I)):
        return None
    digits = re.sub(r"[^\d]", "", text.split(",")[0].split(".")[0])
    return int(digits) if digits and 0 < int(digits) < 10**13 else None


def find_header(rows: list):
    for i, row in enumerate(rows[:45]):
        cells = [norm(c) for c in row]
        if any("intitul" in c for c in cells) and any(("num" in c or c.startswith("n°")) for c in cells):
            return i
    return None


def col(cells: list, *needles, exclude=()):
    for j, c in enumerate(cells):
        if all(n in c for n in needles) and not any(x in c for x in exclude):
            return j
    return None


def parse_sheet(name: str, rows: list) -> list:
    h = find_header(rows)
    if h is None:
        return []
    cells = [norm(c) for c in rows[h]]
    c_title = col(cells, "intitul")
    c_num = col(cells, "num")
    c_amount = col(cells, "montant")
    c_method = col(cells, "méthode") if col(cells, "méthode") is not None else col(cells, "methode")
    # Date limite de dépôt des OFFRES (pas des candidatures) ; pour les prestations intellectuelles, « dépôt des propositions » (dp/p).
    c_deadline = col(cells, "date limite", "offres")
    if c_deadline is None:
        c_deadline = col(cells, "date limite", exclude=("candid",))
    if c_title is None:
        return []
    # Colonne portant « Prévisions » / « Réalisations » : celle où ces mots apparaissent le plus.
    marker_counts = {}
    for row in rows[h + 1 : h + 400]:
        for j, c in enumerate(row):
            if norm(c).startswith(("prévision", "prevision", "réalisation", "realisation")):
                marker_counts[j] = marker_counts.get(j, 0) + 1
    c_marker = max(marker_counts, key=marker_counts.get) if marker_counts else None

    def get(row, j):
        return row[j] if j is not None and j < len(row) else None

    items = []
    current = None
    for row in rows[h + 1 :]:
        title = get(row, c_title)
        marker = norm(get(row, c_marker)) if c_marker is not None else ""
        t = re.sub(r"\s+", " ", str(title)).strip() if title not in (None, "") else ""
        is_title = len(t) >= 8 and not norm(t).startswith(("prévision", "prevision", "réalisation", "realisation", "total", "sous-total", "sous total")) and not re.fullmatch(r"[\d\s.,/-]+", t)
        junk = bool(re.match(r"^(co[uû]t total|total|le (la )?responsable|la responsable|le directeur|la directrice|le ministre|conakry|fait [aà])", norm(t))) or bool(re.match(r"^[A-Za-zÉé/.]{2,8}\s?:\s", t)) or norm(t).startswith("intitulé du projet") or t.endswith(":")
        has_data = any(v not in (None, "") for v in (get(row, c_num), get(row, c_method), get(row, c_amount))) or (c_deadline is not None and to_date(get(row, c_deadline)) is not None)
        if is_title and not junk and has_data:
            current = {"number": get(row, c_num), "object": t, "amount": to_amount(get(row, c_amount)) if c_amount is not None else None,
                       "method": (re.sub(r"\s+", " ", str(get(row, c_method))).strip() or None) if get(row, c_method) not in (None, "") else None,
                       "deadline": None, "sheet": name, "category": category_of(name), "_real": None}
            items.append(current)
        if current is None:
            continue
        d = to_date(get(row, c_deadline)) if c_deadline is not None else None
        if d:
            if marker.startswith(("réalisation", "realisation")):
                current["_real"] = current["_real"] or d
            elif current["deadline"] is None:
                current["deadline"] = d
    for it in items:
        it["deadline"] = it["deadline"] or it["_real"]
        it.pop("_real", None)
        n = it["number"]
        it["number"] = str(int(n)) if isinstance(n, float) and n == int(n) else (str(n).strip() if n not in (None, "") else None)
    return items


def authority_and_year(sheets: list):
    authority = year = None
    for _, rows in sheets:
        for row in rows[:20]:
            cells = list(row)
            for j, c in enumerate(cells):
                n = norm(c)
                if n.startswith("autorité contractante") or n.startswith("autorite contractante"):
                    authority = authority or next((str(x).strip() for x in cells[j + 1 :] if x not in (None, "") and str(x).strip()), None)
                elif n.startswith("exercice budg"):
                    y = next((str(x).strip() for x in cells[j + 1 :] if x not in (None, "") and str(x).strip()), None)
                    year = year or y
        if authority:
            break
    return authority, year


def read_plan(body: bytes) -> dict:
    sheets = sheets_of(body)
    authority, year = authority_and_year(sheets)
    rows = []
    for name, data in sheets:
        rows.extend(parse_sheet(name, data))
    return {"authority": authority, "year": year, "rows": rows, "sheets": [n for n, _ in sheets]}
