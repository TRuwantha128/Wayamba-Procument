const TNR = "Times New Roman";
const GILL = "Gill Sans MT";
const RED = "FFFF0000";
const MONEY = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
const UNIVERSITY_VAT_NO = "409157602-2525";
const COLS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const thin = { style: "thin" };

const pct = (v) => (v % 1 === 0 ? String(v) : v.toFixed(2));

export function addPurchaseOrderSheet(workbook, po, logoImageId) {
  const items = (typeof po.items === "string" ? JSON.parse(po.items) : po.items) || [];
  const campus = po.university_campus || "Kuliyapitiya";
  const office = po.requesting_office_title || po.requesting_office || "";
  const vatRate = po.vat_percentage === null || po.vat_percentage === undefined ? 18 : Number(po.vat_percentage);
  const vatLabel = `${pct(vatRate)}% VAT`;

  const sheet = workbook.addWorksheet(String(po.po_number || "PO").replace(/[\\/*?:[\]]/g, "-").slice(0, 31), {
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });
  sheet.columns = [8.43, 7.22, 16, 24.55, 13.89, 16.66, 15.78, 15].map((width) => ({ width }));

  const cell = (ref, value, font = {}, alignment = {}) => {
    const c = sheet.getCell(ref);
    c.value = value;
    c.font = { name: TNR, size: 12, ...font };
    c.alignment = { vertical: "middle", ...alignment };
    return c;
  };
  const merge = (range, value, font, alignment) => {
    sheet.mergeCells(range);
    return cell(range.split(":")[0], value, font, alignment);
  };
  const edge = (ref, sides) => {
    const c = sheet.getCell(ref);
    c.border = { ...(c.border || {}), ...Object.fromEntries(sides.split("").map((s) => [{ l: "left", r: "right", t: "top", b: "bottom" }[s], thin])) };
  };
  const frame = (r1, c1, r2, c2) => {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const ref = `${COLS[c]}${r}`;
        let s = "";
        if (r === r1) s += "t";
        if (r === r2) s += "b";
        if (c === c1) s += "l";
        if (c === c2) s += "r";
        if (s) edge(ref, s);
      }
    }
  };
  const height = (r, h) => { sheet.getRow(r).height = h; };

  merge("A2:B3", "Order No", { name: "Calibri", size: 10 });
  merge("C2:C3", po.po_number, { name: "Arial", size: 14, bold: true, italic: true }, { horizontal: "left" });
  merge("A4:B4", "VAT No", { name: "Calibri", size: 10 });
  cell("C4", UNIVERSITY_VAT_NO, { name: "Arial", size: 11 }, { horizontal: "left" });
  frame(2, 0, 4, 2);
  edge("B2", "r"); edge("B3", "r"); edge("B4", "r"); edge("A3", "b"); edge("B3", "b"); edge("C3", "b");
  height(4, 15.6);

  if (logoImageId !== null && logoImageId !== undefined) {
    sheet.addImage(logoImageId, { tl: { col: 3.35, row: 0.15 }, ext: { width: 92, height: 92 } });
  }
  merge("E1:H1", "WAYAMBA UNIVERSITY OF SRI LANKA", { name: "Haettenschweiler", size: 16 }, { horizontal: "center" });
  merge("E2:H2", `${campus}.`, { name: "Haettenschweiler", size: 14 }, { horizontal: "center" });
  merge("E3:H3", "PURCHASE ORDER FOR STORES & SERVICES", { name: "Haettenschweiler", size: 10 }, { horizontal: "center" });
  height(1, 21); height(2, 19); height(3, 16);
  height(5, 18); height(6, 15.6);

  merge("A8:H8", "All invoices for goods supplied or services performed on this indent should be sent in duplicate direct", { size: 11 });
  merge("A9:H9", `to the bursar, Wayamba University of Sri Lanka, ${campus}`, { size: 11 });
  height(8, 20.4); height(9, 15.6);

  const addressLines = String(po.supplier_address || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const supplierLines = [
    { text: "The Manager,\n", font: { name: TNR, size: 11, color: { argb: RED } } },
    { text: `${po.supplier_name || ""},\n`, font: { name: TNR, size: 11, color: { argb: RED } } },
    ...addressLines.map((l) => ({ text: `${l}\n`, font: { name: TNR, size: 11, color: { argb: RED } } })),
    ...(po.supplier_phone || po.supplier_mobile ? [{ text: `Tel:-${po.supplier_phone || po.supplier_mobile}\n`, font: { name: TNR, size: 11, color: { argb: RED } } }] : []),
    ...(po.supplier_reference ? [{ text: `Ref. No. ${po.supplier_reference}`, font: { name: TNR, size: 11, italic: true, color: { argb: RED } } }] : []),
  ];
  sheet.mergeCells("A10:D17");
  const sup = sheet.getCell("A10");
  sup.value = { richText: supplierLines };
  sup.alignment = { vertical: "top", horizontal: "left", wrapText: true, indent: 1 };
  frame(10, 0, 17, 3);

  const office1 = (label, value, extra = {}) => [
    { text: label, font: { name: TNR, size: 10, ...extra } },
    { text: `${value}\n`, font: { name: TNR, size: 10, bold: true, ...extra } },
  ];
  sheet.mergeCells("E10:H17");
  const use = sheet.getCell("E10");
  use.value = {
    richText: [
      { text: "For Office Use\n", font: { name: TNR, size: 11, bold: true, underline: true } },
      ...office1("File No                        :-  ", po.job_number || ""),
      ...office1("Approval                     :-  ", po.approval_ref || ""),
      ...office1("Supply committee No:-  ", po.job_number || ""),
      ...office1("Funded by                   :-  ", po.funded_by || "", { color: { argb: RED } }),
      { text: "\n", font: { name: TNR, size: 10 } },
      { text: "P.O Book Ref.              (Page No.        )", font: { name: TNR, size: 10, bold: true } },
    ],
  };
  use.alignment = { vertical: "top", horizontal: "left", wrapText: true, indent: 1 };
  frame(10, 4, 17, 7);
  for (let r = 10; r <= 17; r++) height(r, 15.6);

  merge("A19:H19", "Please supply the under mentioned goods/ Services together with your advice to;", { size: 11 });
  merge("A21:H21", office, { bold: true, italic: true, color: { argb: RED } }, { horizontal: "center", wrapText: true });
  merge("A22:H22", `Wayamba University of Sri Lanka, ${campus}`, { bold: true, italic: true }, { horizontal: "center" });
  height(21, office.length > 95 ? 32 : 16.2); height(22, 16.2);
  merge("A25:H25", `This order has the reference to your respond for our quotation No :-${po.job_number || ""}`, { bold: true, italic: true }, { horizontal: "center" });
  height(25, 16.2);

  let r = 26;
  const head = { bold: true };
  const hAlign = { horizontal: "center", vertical: "top", wrapText: true };
  cell(`A${r}`, "Item", head, hAlign);
  cell(`A${r + 1}`, "No.", head, hAlign);
  merge(`B${r}:B${r + 1}`, "Quantity", head, hAlign);
  merge(`C${r}:D${r + 1}`, "Description of Articles", head, hAlign);
  merge(`E${r}:E${r + 1}`, "Rate", head, hAlign);
  merge(`F${r}:F${r + 1}`, `Unit Value with ${vatLabel}`, head, hAlign);
  merge(`G${r}:G${r + 1}`, `Total Value without ${vatLabel}`, head, hAlign);
  cell(`H${r}`, "Total with VAT", head, hAlign);
  cell(`H${r + 1}`, "Rs.        Cts.", head, { horizontal: "center" });
  COLS.forEach((c) => { frame(r, COLS.indexOf(c), r, COLS.indexOf(c)); frame(r + 1, COLS.indexOf(c), r + 1, COLS.indexOf(c)); });
  height(r, 31.2); height(r + 1, 15.6);
  r += 2;

  let totalNoVat = 0;
  let totalWithVat = 0;
  items.forEach((it, idx) => {
    const rate = Number(it.unitPrice || 0);
    const qty = Number(it.quantity || 1);
    const unitVat = rate * (1 + vatRate / 100);
    totalNoVat += rate * qty;
    totalWithVat += unitVat * qty;
    cell(`A${r}`, it.itemNo ?? idx + 1, {}, { horizontal: "center" });
    cell(`B${r}`, qty, {}, { horizontal: "center" });
    sheet.mergeCells(`C${r}:D${r}`);
    const desc = sheet.getCell(`C${r}`);
    const detail = [it.brand, it.model, it.countryOfOrigin || it.country_of_origin].map((v) => String(v || "").trim()).filter(Boolean).join(", ");
    const main = detail && !String(it.itemName || "").includes(detail) ? `${it.itemName}, ${detail}` : it.itemName || "";
    desc.value = it.warranty
      ? { richText: [{ text: `${main}\n\n`, font: { name: TNR, size: 12 } }, { text: it.warranty, font: { name: TNR, size: 12, bold: true, underline: true } }] }
      : main;
    desc.font = { name: TNR, size: 12 };
    desc.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    [["E", rate], ["F", unitVat], ["G", rate * qty], ["H", unitVat * qty]].forEach(([c, v]) => {
      cell(`${c}${r}`, v, {}, { horizontal: "center" }).numFmt = MONEY;
    });
    COLS.forEach((c, i) => frame(r, i, r, i));
    const lines = Math.ceil(String(main).length / 38) + (it.warranty ? 2 : 0);
    height(r, Math.max(48, lines * 17 + 30));
    r++;
  });

  const notes = [
    ["Note:-01", false],
    [`This Item/s to be supplied within ${po.supply_days || 30} days of this orders`, false],
    ["Note:-02", false],
    ["If you are registered for VAT, Please send", false],
    [" a Tax Invoice and show the Vat value separately", true],
  ];
  if (vatRate === 0) notes.push(["This supplier is not registered for VAT, so no VAT has been added.", false]);
  const notesStart = r;
  notes.forEach(([t, underline]) => {
    cell(`C${r}`, t, { italic: true, underline }, { horizontal: "left" });
    height(r, 15.6);
    r++;
  });
  for (let rr = notesStart; rr < r; rr++) {
    COLS.forEach((c, i) => {
      let s = c === "C" ? "l" : c === "D" ? "r" : "lr";
      if (rr === r - 1) s += "b";
      edge(`${c}${rr}`, s);
    });
  }

  const totals = [
    [`Total without ${vatLabel}`, totalNoVat, null, false],
    [vatLabel, totalNoVat * (vatRate / 100), null, false],
    ["Total with VAT", totalNoVat * (1 + vatRate / 100), totalWithVat, true],
  ];
  totals.forEach(([label, g, h, bold]) => {
    merge(`C${r}:D${r}`, label, {}, { horizontal: "center" });
    const gc = cell(`G${r}`, g, { size: 12.5, bold }, { horizontal: "right" });
    gc.numFmt = MONEY;
    if (h !== null) {
      const hc = cell(`H${r}`, h, { size: 12.5, bold }, { horizontal: "right" });
      hc.numFmt = MONEY;
    }
    COLS.forEach((c, i) => frame(r, i, r, i));
    height(r, 16.2);
    r++;
  });

  r += 2;
  const dots = "..........................";
  [["A", "B", "Prepared By"], ["C", "C", "Checked By"], ["D", "D", "Purchasing Officer"], ["E", "F", "Deputy Bursar/Supplies"]].forEach(([a, b, label]) => {
    const range = a === b ? `${a}${r}` : `${a}${r}:${b}${r}`;
    if (a !== b) sheet.mergeCells(range);
    cell(`${a}${r}`, `${dots}\n${label}`, { name: "Arial", size: 10 }, { horizontal: "center", wrapText: true });
  });
  height(r, 30);
  r++;
  merge(`E${r}:F${r}`, po.contact_phone || "037-2283617", { name: "Calibri", size: 11, bold: true, italic: true }, { horizontal: "center" });
  const dateCell = cell(`H${r}`, po.created_at ? new Date(po.created_at) : new Date(), { name: "Calibri", size: 11 }, { horizontal: "right" });
  dateCell.numFmt = "[$-409]d-mmm-yyyy;@";
  r += 2;

  cell(`A${r}`, "Copy:-", { name: GILL, size: 9 }, { horizontal: "left" });
  merge(`B${r}:H${r}`, office, { name: GILL, size: 9 }, { horizontal: "left" });
  r++;
  merge(`A${r}:H${r}`, "If not delivered within the specified period, please inform to supplies division", { name: GILL, size: 14, bold: true, italic: true, color: { argb: "FFFFFFFF" } }, { horizontal: "left" });
  COLS.forEach((c) => {
    sheet.getCell(`${c}${r}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF595959" } };
  });
  frame(r, 0, r, 7);
  height(r, 22.2);
  r++;
  ["Office Copy", "Payment Copy", "File Copy", "P/O"].forEach((label) => {
    cell(`B${r}`, label, { name: GILL, size: 9 }, { horizontal: "left" });
    height(r, 15);
    r++;
  });

  sheet.pageSetup.printArea = `A1:H${r - 1}`;
  return sheet;
}
