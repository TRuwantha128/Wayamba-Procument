import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import JSZip from "jszip";

const TEMPLATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "templates");

const escapeXml = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const colNumber = (ref) => {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
};

const toExcelDate = (value) => {
  const d = new Date(value);
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return utc / 86400000 + 25569;
};

const cellXml = (ref, style, value) => {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === undefined || value === "") return `<c r="${ref}"${s}/>`;
  if (typeof value === "number") return `<c r="${ref}"${s}><v>${value}</v></c>`;
  const text = escapeXml(value);
  const space = /^\s|\s$/.test(String(value)) ? ' xml:space="preserve"' : "";
  return `<c r="${ref}"${s} t="inlineStr"><is><t${space}>${text}</t></is></c>`;
};

const setCell = (xml, ref, value) => {
  const existing = new RegExp(`<c r="${ref}"(?:\\s[^>]*?)?(?:/>|>[\\s\\S]*?</c>)`);
  const found = xml.match(existing);
  if (found) {
    const style = (found[0].match(/\ss="(\d+)"/) || [])[1];
    return xml.replace(existing, cellXml(ref, style, value));
  }
  const rowNo = ref.match(/\d+$/)[0];
  const rowRe = new RegExp(`(<row r="${rowNo}"[^>]*?)(/>|>([\\s\\S]*?)</row>)`);
  const row = xml.match(rowRe);
  if (!row) return xml;
  const target = colNumber(ref);
  const cells = row[3] || "";
  const cellRe = /<c r="([A-Z]+)\d+"[\s\S]*?(?:\/>|<\/c>)/g;
  let insertAt = cells.length;
  let m;
  while ((m = cellRe.exec(cells))) {
    if (colNumber(m[1]) > target) {
      insertAt = m.index;
      break;
    }
  }
  const newCells = cells.slice(0, insertAt) + cellXml(ref, null, value) + cells.slice(insertAt);
  return xml.replace(rowRe, `${row[1]}>${newCells}</row>`);
};

export async function buildVoucherWorkbook(type, fields) {
  const file = path.join(TEMPLATE_DIR, type === "C" ? "voucher-C.xlsx" : "voucher-R.xlsx");
  const zip = await JSZip.loadAsync(fs.readFileSync(file));

  const wbRels = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const sheetTarget = (wbRels.match(/Target="\/?(?:xl\/)?(worksheets\/sheet\d+\.xml)"/) || [])[1] || "worksheets/sheet1.xml";
  const sheetPath = `xl/${sheetTarget}`;
  let xml = await zip.file(sheetPath).async("string");

  for (const [ref, value] of Object.entries(fields)) {
    xml = setCell(xml, ref, value);
  }
  zip.file(sheetPath, xml);

  if (zip.file("xl/calcChain.xml")) {
    zip.remove("xl/calcChain.xml");
    const types = await zip.file("[Content_Types].xml").async("string");
    zip.file("[Content_Types].xml", types.replace(/<Override[^>]*calcChain[^>]*\/>/g, ""));
    zip.file("xl/_rels/workbook.xml.rels", wbRels.replace(/<Relationship[^>]*calcChain[^>]*\/>/g, ""));
  }
  const wbXml = await zip.file("xl/workbook.xml").async("string");
  zip.file(
    "xl/workbook.xml",
    /<calcPr[^>]*\/>/.test(wbXml)
      ? wbXml.replace(/<calcPr([^>]*?)\s*\/>/, (m, attrs) => `<calcPr${attrs.replace(/\sfullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`)
      : wbXml
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export const voucherCells = (v) => {
  const ann = v.annexures || {};
  const vat = Number(v.vat_percentage || 0);
  const lines = String(v.payee_address || "").split(/\n/).map((s) => s.trim()).filter(Boolean);
  const annx = (x) => (x ? `(Annx. ${x})` : "");
  return {
    L2: v.voucher_type === "C" ? "Capital" : "Recurrent",
    N3: ann.count || "",
    E11: Number(v.financial_year) || "",
    K11: `${v.voucher_type} - ${v.voucher_no || ""}`,
    E13: v.object_code || "",
    D15: v.supplier_name || "",
    B16: lines.join(" "),
    B21: toExcelDate(v.voucher_date || new Date()),
    M20: Number(v.amount_without_vat || 0),
    D21: vat > 0 ? `VAT Amount ${vat}%` : "VAT Amount",
    M21: vat > 0 ? Number(v.vat_amount || 0) : "",
    D22: v.description ? `Being Payment for ${v.description}` : "",
    K22: Number(v.payable_amount || 0),
    D23: v.invoice_no ? `Invoice No: - ${v.invoice_no}` : "",
    G23: annx(ann.invoice),
    K23: Number(v.stamp_fee || 0) > 0 ? Number(v.stamp_fee) : "",
    D24: v.inventory_no ? `Inventory No ;- ${v.inventory_no}` : "",
    G24: annx(ann.inventory),
    K24: Number(v.net_payable || 0),
    E25: v.order_no || "",
    G25: annx(ann.order),
    D26: v.approval_label ? `${v.approval_label} ` : "",
    G26: annx(ann.approval),
    G28: /^\d+(\.\d+)?$/.test(String(v.ledger_folio || "")) ? Number(v.ledger_folio) : v.ledger_folio || "",
    H29: v.authority_ref || "",
    F30: v.amount_words || "",
    M30: Number(v.payable_amount || 0),
  };
};
