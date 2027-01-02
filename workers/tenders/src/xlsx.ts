// Écrit un vrai fichier Excel (.xlsx) d'une seule feuille, sans bibliothèque : un .xlsx est une archive ZIP de petits
// fichiers XML. Les fichiers sont rangés sans compression (méthode « store »), suffisant pour nos tailles.

export type Cell =
  | { kind: "text"; value: string | null }
  | { kind: "date"; value: string | null } // AAAA-MM-JJ…
  | { kind: "number"; value: number | null }
  | { kind: "link"; value: string | null; label: string }
  | { kind: "daysLeft"; dateColumn: string; value: string | null }; // formule : date limite - aujourd'hui

export interface Column {
  title: string;
  width: number;
}

const encoder = new TextEncoder();

function xml(value: string): string {
  return value
    // Caractères de contrôle interdits en XML (fréquents dans les textes lus par OCR) : ils rendraient le fichier illisible.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

// Excel compte les jours depuis le 30/12/1899.
function serial(date: string | null): number | null {
  const match = date ? /^(\d{4})-(\d{2})-(\d{2})/.exec(date) : null;
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000 + 25_569 : null;
}

// Styles (voir STYLES) : 0 normal, 1 titre, 2 texte sur plusieurs lignes, 3 date, 4 nombre, 5 lien.
function cellXml(cell: Cell, ref: string, row: number): string {
  if (cell.kind === "date") {
    const n = serial(cell.value);
    return n === null ? "" : `<c r="${ref}" s="3"><v>${n}</v></c>`;
  }
  if (cell.kind === "number") return cell.value === null ? "" : `<c r="${ref}" s="4"><v>${cell.value}</v></c>`;
  if (cell.kind === "daysLeft") {
    const n = serial(cell.value);
    if (n === null) return "";
    return `<c r="${ref}" s="2"><f>${cell.dateColumn}${row}-TODAY()</f><v>${n - Math.floor(Date.now() / 86_400_000) - 25_569}</v></c>`;
  }
  const text = cell.kind === "link" ? (cell.value ? cell.label : "") : (cell.value ?? "");
  if (!text) return "";
  return `<c r="${ref}" s="${cell.kind === "link" ? 5 : 2}" t="inlineStr"><is><t xml:space="preserve">${xml(text.slice(0, 32_000))}</t></is></c>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF4F7A22"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF16211A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><dxfs count="1"><dxf><font><b/><color rgb="FFB42318"/></font></dxf></dxfs></styleSheet>`;

export function buildXlsx(sheetName: string, columns: Column[], rows: Cell[][]): Uint8Array {
  const lastRow = rows.length + 1;
  const range = `A1:${columnName(columns.length - 1)}${lastRow}`;
  const links: string[] = [];
  const targets: string[] = [];

  const body = rows
    .map((cells, r) => {
      const row = r + 2;
      const inner = cells
        .map((cell, c) => {
          const ref = `${columnName(c)}${row}`;
          if (cell.kind === "link" && cell.value) {
            targets.push(`<Relationship Id="rId${targets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(cell.value)}" TargetMode="External"/>`);
            links.push(`<hyperlink ref="${ref}" r:id="rId${targets.length}"/>`);
          }
          return cellXml(cell, ref, row);
        })
        .join("");
      return `<row r="${row}">${inner}</row>`;
    })
    .join("");

  // « Jours restants » en rouge à 7 jours ou moins.
  const daysColumn = rows[0]?.findIndex((cell) => cell.kind === "daysLeft") ?? -1;
  const days = columnName(Math.max(0, daysColumn));
  const alert =
    daysColumn >= 0
      ? `<conditionalFormatting sqref="${days}2:${days}${lastRow}"><cfRule type="expression" dxfId="0" priority="1"><formula>AND(ISNUMBER(${days}2),${days}2&lt;=7)</formula></cfRule></conditionalFormatting>`
      : "";

  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const sheet = `${head}<worksheet xmlns="${main}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("")}</cols><sheetData><row r="1" ht="24" customHeight="1">${columns
    .map((c, i) => `<c r="${columnName(i)}1" s="1" t="inlineStr"><is><t>${xml(c.title)}</t></is></c>`)
    .join("")}</row>${body}</sheetData><autoFilter ref="${range}"/>${alert}${links.length > 0 ? `<hyperlinks>${links.join("")}</hyperlinks>` : ""}</worksheet>`;

  return zip([
    ["[Content_Types].xml", `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${xml(sheetName)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(sheetName)}'!$A$1:$${columnName(columns.length - 1)}$${lastRow}</definedName></definedNames><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheet],
    ["xl/worksheets/_rels/sheet1.xml.rels", `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${targets.join("")}</Relationships>`],
  ]);
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: [name: string, content: string][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    // Champs communs à l'en-tête local et au répertoire : version, options (noms UTF-8), sans compression, date fixe (01/01/2027).
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(2, 0x0800, true);
    common.setUint16(8, ((2027 - 1980) << 9) | (1 << 5) | 1, true);
    common.setUint32(10, crc32(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, nameBytes.length, true);
    const shared = new Uint8Array(common.buffer);

    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), shared, nameBytes, data);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, offset, true);
    directory.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), shared, new Uint8Array(tail.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const directorySize = directory.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);

  const out = new Uint8Array(offset + directorySize + 22);
  let position = 0;
  for (const part of [...parts, ...directory, new Uint8Array(end.buffer)]) {
    out.set(part, position);
    position += part.length;
  }
  return out;
}
