import ExcelJS from "exceljs";

const FONT = "Times New Roman";
const thin = { style: "thin" };
const box = { top: thin, left: thin, bottom: thin, right: thin };
const MONEY = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];

const HEADERS = [
  "Company",
  "Item no",
  "Qty",
  "Description of Articles",
  "Rate\n(Rs.)",
  "Unit Value with 18% VAT (Rs.)",
  "Total Value without 18% VAT\n(Rs.)",
  "Total Value with 18% VAT\n(Rs.)",
  "Total Company Value with 18% VAT\n(Rs.)",
];

const WIDTHS = {
  MINOR: [11.29, 5.57, 7.86, 24.29, 14.29, 14.29, 14.29, 14.29, 16.43],
  MAJOR: [13.43, 6.43, 5.86, 27.71, 14.29, 14.29, 14.29, 15.43, 16.43],
};

const fmtDay = (v) => {
  if (!v) return "";
  const dt = new Date(v);
  return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
};

const linesFor = (text, charsPerLine) =>
  String(text || "")
    .split("\n")
    .reduce((n, part) => n + Math.max(1, Math.ceil(part.length / charsPerLine)), 0);

const withStop = (s) => {
  const t = String(s || "").trim();
  return !t || /[.!?]$/.test(t) ? t : `${t}.`;
};

export function buildCommitteeWorkbook(d, kind) {
  const isMajor = kind === "MAJOR";
  const isRepeat = kind === "REPEAT";
  const widths = isMajor ? WIDTHS.MAJOR : WIDTHS.MINOR;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1", {
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.53, right: 0.53, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
    properties: { defaultRowHeight: 15.75 },
  });
  sheet.columns = widths.map((width) => ({ width }));

  const font = (extra = {}) => ({ name: FONT, size: 12, ...extra });
  const height = (row, h) => { sheet.getRow(row).height = h; };
  const text = (range, value, { bold = false, align = "left", wrap = true } = {}) => {
    const [from, to] = range.split(":");
    if (to && to !== from) sheet.mergeCells(range);
    const c = sheet.getCell(from);
    c.value = value;
    c.font = font({ bold });
    c.alignment = { horizontal: align, vertical: "middle", wrapText: wrap };
    return c;
  };
  const rich = (parts) => ({
    richText: parts.map((p) => (typeof p === "string" ? { text: p, font: font() } : { text: p.b, font: font({ bold: true }) })),
  });

  const title = d.itemsTitle || (d.recommendedSuppliers || []).map((s) => s.itemName).filter(Boolean).join(", ");
  let r = 1;

  if (isMajor) {
    text(`A${r}:I${r}`, "Procurement Committee Meeting - MAJOR PROCUREMENT GUIDELINE REFERENCES: 2.11.3", { bold: true, align: "center" });
    height(r, 15.75);
    r += 2;
    text(`A${r}:D${r}`, `File No: ${d.jobNumber}`, { bold: true });
    height(r, 15.75);
    r += 2;
    text(`A${r}:I${r}`, rich([
      "Quotations were called from ",
      { b: String(d.suppliersCalled ?? "") },
      " suppliers and responded only ",
      { b: String(d.suppliersResponded ?? 0).padStart(2, "0") },
      ". The major committee report is based on Technical Evaluation Committee report.",
    ]));
    height(r, 32.25);
    r += 2;
    text(`A${r}:I${r}`, "Forwarded for the approval of the DPC (Major) Committee.");
    r += 1;
    height(r, 14.25);
    r += 1;
  } else {
    text(`A${r}:F${r}`, `Procurement Committee Meeting - Minor`, { bold: true, align: "center" });
    height(r++, 15.75);
    text(`A${r}:F${r}`, "PROCUREMENT GUIDELINE REFERENCES: 2.11.3", { bold: true, align: "center" });
    height(r++, 15.75);
    text(`A${r}:F${r}`, title ? `Purchasing of ${title}` : "", { bold: true, align: "center" });
    height(r++, 15.75);
    r += 1;
    height(r++, 20.25);
    const file = text(`F${r}:H${r}`, `File No: ${d.jobNumber}`, { bold: true, align: "center" });
    ["F", "G", "H"].forEach((c) => { sheet.getCell(`${c}${r}`).border = box; });
    file.border = box;
    height(r, 15.75);
    r += 2;

    let summary;
    if (isRepeat) {
      const sources = [...new Set((d.recommendedSuppliers || []).map((s) => s.sourcePoNumber).filter(Boolean))];
      summary = rich([
        "According to the procurement guideline 3.6, procurements of goods can be increased upto 50% of the total contract amount. ",
        withStop(d.reason),
        sources.length ? ` (refer previous purchase order ${sources.join(", ")}).` : "",
        " Forwarded for the approval of the DPC (Minor) committee.",
      ].filter(Boolean));
    } else {
      const pages = d.tecReportPageFrom || d.tecReportPageTo;
      summary = rich([
        "Quotations are called from ",
        { b: String(d.suppliersCalled ?? "") },
        " suppliers and responded only ",
        { b: String(d.suppliersResponded ?? 0).padStart(2, "0") },
        ". The minor committee report is based on Technical Evaluation Committee report ",
        ...(pages
          ? ["Page No ", { b: `${d.tecReportPageFrom || "?"}-${d.tecReportPageTo || "?"}` }]
          : [`No ${d.tecReportRef || `TEC/${d.jobNumber}`}${d.decidedAt ? ` dated ${fmtDay(d.decidedAt)}` : ""}`]),
        ". Forward for the approval of the DPC(Minor) Committee",
      ]);
    }
    text(`A${r}:I${r}`, summary);
    height(r, isRepeat ? 55.5 : 49.5);
    r += isRepeat ? 4 : 5;

    text(`A${r}:E${r}`, "Deputy Bursar / Supplies");
    height(r, 15.75);
    r += 2;
    text(`A${r}:I${r}`, "The UPC (Minor) met on ……………………... at ………….. in the Vice Chancellor's Office decided to purchase the following Items;");
    height(r, 31.5);
    r += 1;
    height(r, 14.25);
    r += 1;
  }

  HEADERS.forEach((h, i) => {
    const c = sheet.getCell(r, i + 1);
    c.value = h;
    c.font = font({ bold: true });
    c.alignment = { horizontal: i === 0 ? "left" : "center", vertical: "middle", wrapText: true };
    c.border = box;
  });
  height(r, isMajor ? 78.75 : 69.75);
  r++;

  const groups = [];
  const byName = new Map();
  for (const s of d.recommendedSuppliers || []) {
    if (!byName.has(s.supplierName)) {
      const g = { supplierName: s.supplierName, items: [] };
      byName.set(s.supplierName, g);
      groups.push(g);
    }
    byName.get(s.supplierName).items.push(s);
  }

  const borderRow = (row) => COLS.forEach((c) => { sheet.getCell(`${c}${row}`).border = box; });
  const money = (cell, value, bold = false) => {
    cell.value = value;
    cell.numFmt = MONEY;
    cell.font = font({ bold });
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  };

  let itemNo = 1;
  let grand = 0;
  for (const g of groups) {
    let companyTotal = 0;
    for (const item of g.items) {
      const rate = Number(item.unitPrice || 0);
      const qty = Number(item.quantity || 1);
      const vatPct = item.vatReceived ? Number(item.vatPercentage || 0) : 0;
      const unitWithVat = rate * (1 + vatPct / 100);
      const totalNoVat = rate * qty;
      const totalWithVat = unitWithVat * qty;
      companyTotal += totalWithVat;

      const values = [g.supplierName, itemNo, qty, item.itemName];
      itemNo++;
      values.forEach((v, i) => {
        const c = sheet.getCell(r, i + 1);
        c.value = v;
        c.font = font();
        c.alignment = { horizontal: i === 1 || i === 2 ? "center" : "left", vertical: "middle", wrapText: true };
      });
      money(sheet.getCell(r, 5), rate);
      money(sheet.getCell(r, 6), unitWithVat);
      money(sheet.getCell(r, 7), totalNoVat);
      money(sheet.getCell(r, 8), totalWithVat);
      borderRow(r);
      const lines = Math.max(linesFor(g.supplierName, widths[0] - 1), linesFor(item.itemName, widths[3] + 1), 2);
      height(r, Math.max(isMajor ? 78.75 : 47.25, lines * 16 + 18));
      r++;
    }
    money(sheet.getCell(`I${r}`), companyTotal, true);
    if (isMajor) sheet.getCell(`I${r}`).alignment = { horizontal: "right", vertical: "middle" };
    borderRow(r);
    height(r, isMajor ? 25.5 : 33);
    grand += companyTotal;
    r++;
  }

  if (groups.length > 1) {
    borderRow(r);
    height(r, 12.75);
    r++;
    money(sheet.getCell(`H${r}`), grand, true);
    money(sheet.getCell(`I${r}`), grand, true);
    sheet.getCell(`H${r}`).alignment = { horizontal: "right", vertical: "middle" };
    sheet.getCell(`I${r}`).alignment = { horizontal: "right", vertical: "middle" };
    borderRow(r);
    height(r, 22.5);
    r++;
  }
  if (!groups.length) {
    borderRow(r);
    height(r, 33);
    r++;
  }

  r += isMajor ? 2 : 3;
  text(`A${r}`, "Prepared By:", { wrap: false });
  text(`G${r}`, "Checked By:", { wrap: false });
  height(r, 19.5);

  if (!isMajor) {
    for (let i = 0; i < 4; i++) height(++r, 19.5);
    r++;
    text(`A${r}:C${r}`, "----------------------\nVice Chancellor", { align: "center" });
    text(`E${r}:F${r}`, "-------------------------\nRegistrar", { align: "center" });
    text(`H${r}:I${r}`, "------------------\nBursar", { align: "center" });
    height(r, 47.25);
  }

  sheet.pageSetup.printArea = `A1:I${r}`;
  return workbook;
}
