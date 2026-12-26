// A plain Excel file: an uncompressed zip with a little XML in it. Loaded only when someone downloads one.
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACK = 'http://schemas.openxmlformats.org/package/2006';
const LONGEST = 32767; // letters in one cell

const pad = (n) => String(n).padStart(2, '0');
const isTime = (value) => /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value);
const localTime = (value) => {
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? value : `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
};
const SIGNS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// XML has no way to write these characters, and one of them makes the whole file unreadable.
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu; // with `u`, only half pairs of the last range
const escape = (value) => String(value).slice(0, LONGEST).replace(NOT_XML, '').replace(/[&<>"]/g, (c) => SIGNS[c]);

const cell = (value, style) => {
  if (typeof value === 'number') return `<c${style}><v>${value}</v></c>`;
  const text = isTime(value) ? localTime(value) : value;
  // As text, so nothing in it can run as a formula.
  return text === '' ? `<c${style}/>` : `<c${style} t="inlineStr"><is><t xml:space="preserve">${escape(text)}</t></is></c>`;
};
const widthOf = (rows, column) => rows.slice(0, 200).reduce((most, row) => Math.max(most, Math.min(50, String(row[column]).length + 2)), 8);
const sheetXml = ({ rows }) => [
  `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>`,
  ...rows[0].map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${widthOf(rows, i)}" customWidth="1"/>`),
  '</cols><sheetData>',
  ...rows.map((row, i) => `<row>${row.map((value) => cell(value, i ? '' : ' s="1"')).join('')}</row>`),
  '</sheetData></worksheet>',
].join('');

let table;
const crc32 = (bytes) => {
  table ||= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = table[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

/** Numbers of two or four bytes, the way zip writes them: record([value, bytes], …). */
const record = (...fields) => {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [, size]) => sum + size, 0)));
  let at = 0;
  fields.forEach(([value, size]) => { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; });
  return new Uint8Array(view.buffer);
};

const zip = (files) => {
  const parts = [];
  const index = [];
  let at = 0;
  let indexSize = 0;
  files.forEach(([path, text]) => {
    const name = new TextEncoder().encode(path);
    const body = new TextEncoder().encode(text);
    // version, names are UTF-8, not compressed, time, date (1 January 1980), checksum, sizes, length of the name, nothing extra
    const facts = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [33, 2], [crc32(body), 4], [body.length, 4], [body.length, 4], [name.length, 2], [0, 2]];
    const head = record([0x04034b50, 4], ...facts);
    const entry = record([0x02014b50, 4], [20, 2], ...facts, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]);
    parts.push(head, name, body);
    index.push(entry, name);
    at += head.length + name.length + body.length;
    indexSize += entry.length + name.length;
  });
  return new Blob([...parts, ...index, record([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [indexSize, 4], [at, 4], [0, 2])], { type: TYPE });
};

/** An Excel file from [{ name, rows }]. The first row of each sheet is its heading. */
export function toXlsx(sheets) {
  const each = (make) => sheets.map((sheet, i) => make(i + 1, sheet)).join('');
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PACK}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>${each((n, { name }) => `<sheet name="${escape(name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PACK}/relationships">${each((n) => `<Relationship Id="rId${n}" Type="${RELS}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)]),
  ]);
}
