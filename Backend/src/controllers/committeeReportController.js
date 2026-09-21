import { committeeReportService } from "../services/committeeReportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";
import ExcelJS from "exceljs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const getLogoBase64 = () => {
  const candidates = [
    path.join(__dirname, "../../uploads/logo.jpeg"),
    path.join(__dirname, "../../uploads/logo.jpg"),
    path.join(__dirname, "../../uploads/1.jpeg"),
    path.join(__dirname, "../../../Frontend/src/assets/1.jpeg"),
    path.join(__dirname, "../../Frontend/src/assets/1.jpeg"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        return `data:image/jpeg;base64,${fs.readFileSync(p).toString("base64")}`;
      }
    } catch {}
  }
  return null;
};

export const committeeReportController = {
  generateReport: asyncHandler(async (req, res) => {
    const result = await committeeReportService.generateCommitteeReport(
      req.user,
      Number(req.params.scheduleId),
      req.body
    );  
    res.status(201).json({
      data: result,
      message: "Committee report generated successfully",
    });
  }),

  getReport: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getCommitteeReport(
      req.user,
      Number(req.params.scheduleId)
    );
    res.json({ data: result });
  }),

 downloadReportHtml: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getReportAsJson(req.user, Number(req.params.scheduleId));
  const d = result.data;
  const isMinor = d.committeeType !== "MAJOR";

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Committee Report");
  sheet.columns = [
    { width: 15 }, { width: 6 }, { width: 5 }, { width: 20 },
    { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 11 },
  ];
 sheet.pageSetup = {
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  const FONT = "Times New Roman";
  const thin = { style: "thin" };
  const allBorders = { top: thin, left: thin, bottom: thin, right: thin };

  const fmtDay = (v) => {
    if (!v) return "";
    const dt = new Date(v);
    return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
  };
  const tecRefText = (d.tecReportPageFrom || d.tecReportPageTo)
    ? `report Page No ${d.tecReportPageFrom || "?"}-${d.tecReportPageTo || "?"}`
    : `report No ${d.tecReportRef || `TEC/${d.jobNumber}`}${d.decidedAt ? ` dated ${fmtDay(d.decidedAt)}` : ""}`;

  let r = 1;
  const addMergedText = (range, text, { size = 12, bold = true, align = "center", wrap = true } = {}) => {
    sheet.mergeCells(range);
    const anchor = range.split(":")[0];
    const c = sheet.getCell(anchor);
    c.value = text;
    c.font = { name: FONT, size, bold };
    c.alignment = { horizontal: align, vertical: "middle", wrapText: wrap };
    return c;
  };

  if (isMinor) {
    addMergedText(`A${r}:F${r}`, "Procurement Committee Meeting - Minor", { size: 13 }); r++;
    addMergedText(`A${r}:F${r}`, "PROCUREMENT GUIDELINE REFERENCES: 2.11.3", { size: 11 }); r++;
    if (d.itemsTitle) { addMergedText(`A${r}:F${r}`, `Purchasing of ${d.itemsTitle}`, { size: 11 }); r++; }
    r += 2; // two blank rows (QR area in original form — left blank here)

    addMergedText(`G${r}:I${r}`, `File No: ${d.jobNumber}`, { size: 11, align: "center" });
    sheet.getCell(`G${r}`).border = allBorders;
    r++;
    r++; // blank row

    const summaryLine = `Quotations are called from ${d.suppliersCalled} suppliers and responded only ${String(d.suppliersResponded).padStart(2, "0")}. The minor committee report is based on Technical Evaluation Committee ${tecRefText}. Forward for the approval of the DPC(Minor) Committee`;
    sheet.mergeCells(`A${r}:I${r + 1}`);
    const summaryCell = sheet.getCell(`A${r}`);
    summaryCell.value = summaryLine;
    summaryCell.font = { name: FONT, size: 11, bold: false };
    summaryCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
    r += 2;

    r += 3; // three blank rows

    addMergedText(`A${r}:E${r}`, "Deputy Bursar / Supplies", { size: 11, align: "left" }); r++;
    r++; // blank row

    sheet.mergeCells(`A${r}:I${r + 1}`);
    const meetingCell = sheet.getCell(`A${r}`);
    meetingCell.value = "The UPC (Minor) met on ……………………... at ………….. in the Vice Chancellor's Office decided to purchase the following Items;";
    meetingCell.font = { name: FONT, size: 11, bold: false };
    meetingCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
    r += 2; // blank row

  } else {
    addMergedText(`A${r}:F${r}`, "Procurement Committee Meeting - MAJOR PROCUREMENT GUIDELINE REFERENCES: 2.11.3", { size: 12 }); r++;
    if (d.itemsTitle) { addMergedText(`A${r}:F${r}`, `Purchasing of ${d.itemsTitle}`, { size: 11 }); r++; }
    r++;

    addMergedText(`G${r}:I${r}`, `File No: ${d.jobNumber}`, { size: 11, align: "center" });
    sheet.getCell(`G${r}`).border = allBorders;
    r++;
    r++; // blank row

    const summaryLine = `Quotations were called from ${d.suppliersCalled} suppliers and responded only ${String(d.suppliersResponded).padStart(2, "0")}. The major committee report is based on Technical Evaluation Committee ${tecRefText}. Forwarded for the approval of the DPC (Major) Committee.`;
    sheet.mergeCells(`A${r}:I${r + 1}`);
    const summaryCell = sheet.getCell(`A${r}`);
    summaryCell.value = summaryLine;
    summaryCell.font = { name: FONT, size: 11, bold: false };
    summaryCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
    r += 2;

    r += 3;
    addMergedText(`A${r}:E${r}`, "Deputy Bursar / Supplies", { size: 11, align: "left" }); r++;
    r++;

    sheet.mergeCells(`A${r}:I${r + 1}`);
    const majorMeetingCell = sheet.getCell(`A${r}`);
    majorMeetingCell.value = "The UPC (Major) met on ……………………... at ………….. and decided to purchase the following Items;";
    majorMeetingCell.font = { name: FONT, size: 11, bold: false };
    majorMeetingCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
    r += 2;
  }

  const headers = [
    "Company", "Item no", "Qty", "Description of Articles", "Rate\n(Rs.)",
    "Unit Value with 18% VAT (Rs.)", "Total Value without 18% VAT\n(Rs.)",
    "Total Value with 18% VAT\n(Rs.)", "Total Company Value with 18% VAT\n(Rs.)",
  ];
  headers.forEach((h, i) => {
    const cell = sheet.getCell(r, i + 1);
    cell.value = h;
    cell.font = { name: FONT, bold: true, size: 11 };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = allBorders;
  });
  sheet.getRow(r).height = 95;
  r++;

  // Group recommended suppliers by company
  const groups = [];
  const groupMap = {};
  for (const s of d.recommendedSuppliers || []) {
    if (!groupMap[s.supplierName]) {
      groupMap[s.supplierName] = { supplierName: s.supplierName, items: [] };
      groups.push(groupMap[s.supplierName]);
    }
    groupMap[s.supplierName].items.push(s);
  }

  let itemNo = 1;
  for (const group of groups) {
    const startRow = r;
    let companyTotal = 0;

    for (const item of group.items) {
      const rate = parseFloat(item.unitPrice || 0);
      const qty = parseFloat(item.quantity || 1);
      const vatPct = item.vatReceived ? parseFloat(item.vatPercentage || 0) : 0;
      const unitWithVat = rate * (1 + vatPct / 100);
      const totalWithoutVat = rate * qty;
      const totalWithVat = totalWithoutVat * (1 + vatPct / 100);
      companyTotal += totalWithVat;

      const rowVals = [
        group.items[0] === item ? group.supplierName : "",
        itemNo++, qty, item.itemName,
        rate, unitWithVat, totalWithoutVat, totalWithVat, "",
      ];
     rowVals.forEach((v, i) => {
        const cell = sheet.getCell(r, i + 1);
        cell.value = v;
        cell.font = { name: FONT, size: 11 };
        cell.border = allBorders;
        if (i >= 4 && i <= 7 && typeof v === "number") cell.numFmt = "#,##0.00";
        cell.alignment = { vertical: "middle", wrapText: true, horizontal: i === 3 ? "left" : "center" };
      });
      sheet.getRow(r).height = 90;
      r++;
    }

    if (group.items.length > 1) {
      sheet.mergeCells(`A${startRow}:A${r - 1}`);
    }

    sheet.mergeCells(`A${r}:H${r}`);
    const blankCell = sheet.getCell(`A${r}`);
    blankCell.border = { top: thin, bottom: thin };
    const totalCell = sheet.getCell(`I${r}`);
    totalCell.value = companyTotal;
    totalCell.numFmt = "#,##0.00";
    totalCell.font = { name: FONT, bold: true, size: 10 };
    totalCell.border = allBorders;
    totalCell.alignment = { horizontal: "center", vertical: "middle" };
    r++;
  }

  if (groups.length > 1) {
    sheet.mergeCells(`A${r}:G${r}`);
    const label = sheet.getCell(`A${r}`);
    label.value = "Grand Total";
    label.font = { name: FONT, bold: true, size: 11 };
    label.alignment = { horizontal: "right", vertical: "middle" };
    const hCell = sheet.getCell(`H${r}`);
    hCell.value = d.totalAmountJob;
    hCell.numFmt = "#,##0.00";
    hCell.font = { name: FONT, bold: true, size: 10 };
    hCell.border = allBorders;
    const iCell = sheet.getCell(`I${r}`);
    iCell.value = d.totalAmountJob;
    iCell.numFmt = "#,##0.00";
    iCell.font = { name: FONT, bold: true, size: 10 };
    iCell.border = allBorders;
    r++;
  }

  const notRecommended = (d.rejectedSuppliers || []).filter((s) => s.status && s.status !== "RECOMMENDED");
  const decisionText = { REJECTED: "Rejected", RECALL: "Recall", CALL_SAMPLE: "Call Sample", NOT_QUOTED: "Not Quoted" };
  if (notRecommended.length > 0 || (d.itemsNotAwarded || []).length > 0) {
    r += 2;
    sheet.mergeCells(`A${r}:I${r}`);
    const nrTitle = sheet.getCell(`A${r}`);
    nrTitle.value = "Quotations not recommended by the Technical Evaluation Committee";
    nrTitle.font = { name: FONT, bold: true, size: 11 };
    r++;

    if (notRecommended.length > 0) {
      const nrHead = [["A", "B", "Company"], ["C", "D", "Description of Articles"], ["E", "F", "TEC Decision"], ["G", "I", "Reason"]];
      nrHead.forEach(([from, to, text]) => {
        sheet.mergeCells(`${from}${r}:${to}${r}`);
        const c = sheet.getCell(`${from}${r}`);
        c.value = text;
        c.font = { name: FONT, bold: true, size: 10 };
        c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        c.border = allBorders;
      });
      r++;
      for (const s of notRecommended) {
        const vals = [
          ["A", "B", s.supplierName],
          ["C", "D", s.itemName],
          ["E", "F", decisionText[s.status] || s.status],
          ["G", "I", s.remarks && s.remarks !== "—" ? s.remarks : ""],
        ];
        vals.forEach(([from, to, text]) => {
          sheet.mergeCells(`${from}${r}:${to}${r}`);
          const c = sheet.getCell(`${from}${r}`);
          c.value = text;
          c.font = { name: FONT, size: 10 };
          c.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
          c.border = allBorders;
        });
        sheet.getRow(r).height = 30;
        r++;
      }
    }

    if ((d.itemsNotAwarded || []).length > 0) {
      r++;
      sheet.mergeCells(`A${r}:I${r}`);
      const na = sheet.getCell(`A${r}`);
      na.value = `Items not awarded: ${(d.itemsNotAwarded || []).map((i) => i.name).join(", ")}`;
      na.font = { name: FONT, size: 10, italic: true };
      na.alignment = { horizontal: "left", wrapText: true };
      r++;
    }
  }

  const committee = d.committee;
  if (committee && committee.status && committee.status !== "PENDING") {
    r += 2;
    sheet.mergeCells(`A${r}:I${r}`);
    const decTitle = sheet.getCell(`A${r}`);
    decTitle.value = `Decision of the ${committee.type} Procurement Committee`;
    decTitle.font = { name: FONT, bold: true, size: 11 };
    r++;

    const statusText = {
      APPROVED: "Approved",
      REJECTED: "Rejected",
      CLARIFICATION_REQUESTED: "Clarification requested",
      RECOMMEND_AMENDMENT: "Amendment recommended",
    };

    sheet.mergeCells(`A${r}:I${r}`);
    const decLine = sheet.getCell(`A${r}`);
    decLine.value = `${statusText[committee.status] || committee.status} on ${fmtDay(committee.decidedAt)} with the agreement of all ${committee.members.length} committee member(s).${committee.decisionNotes ? ` Notes: ${committee.decisionNotes}` : ""}`;
    decLine.font = { name: FONT, size: 10 };
    decLine.alignment = { horizontal: "left", vertical: "top", wrapText: true };
    sheet.getRow(r).height = 30;
    r++;

    const memHead = [["A", "C", "Committee member"], ["D", "E", "Decision"], ["F", "I", "Notes"]];
    memHead.forEach(([from, to, text]) => {
      sheet.mergeCells(`${from}${r}:${to}${r}`);
      const c = sheet.getCell(`${from}${r}`);
      c.value = text;
      c.font = { name: FONT, bold: true, size: 10 };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      c.border = allBorders;
    });
    r++;

    for (const m of committee.members) {
      const vals = [
        ["A", "C", m.designation ? `${m.name} (${m.designation})` : m.name],
        ["D", "E", m.decisionLabel || statusText[m.decision] || "Not decided"],
        ["F", "I", m.notes || ""],
      ];
      vals.forEach(([from, to, text]) => {
        sheet.mergeCells(`${from}${r}:${to}${r}`);
        const c = sheet.getCell(`${from}${r}`);
        c.value = text;
        c.font = { name: FONT, size: 10 };
        c.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
        c.border = allBorders;
      });
      sheet.getRow(r).height = 26;
      r++;
    }
  }

  r += 4;
  sheet.mergeCells(`A${r}:C${r}`);
  sheet.getCell(`A${r}`).value = "Prepared By:";
  sheet.getCell(`A${r}`).font = { name: FONT, bold: true, size: 11 };
  sheet.mergeCells(`G${r}:I${r}`);
  sheet.getCell(`G${r}`).value = "Checked By:";
  sheet.getCell(`G${r}`).font = { name: FONT, bold: true, size: 11 };
  r += 4;

  if (isMinor) {
    sheet.mergeCells(`A${r}:B${r}`);
    const vcDashCell = sheet.getCell(`A${r}`);
    vcDashCell.value = "----------------------";
    vcDashCell.alignment = { horizontal: "right", vertical: "bottom" };

    sheet.mergeCells(`E${r}:F${r}`);
    sheet.getCell(`E${r}`).value = "-------------------------";

    sheet.mergeCells(`H${r}:I${r}`);
    const bursarDashCell = sheet.getCell(`H${r}`);
    bursarDashCell.value = "------------------";
    bursarDashCell.alignment = { horizontal: "center", vertical: "bottom" };
    r++;
    sheet.mergeCells(`A${r}:C${r}`);
    sheet.getCell(`A${r}`).value = "Vice Chancellor";
    sheet.mergeCells(`E${r}:F${r}`);
    sheet.getCell(`E${r}`).value = "Registrar";
    sheet.mergeCells(`H${r}:I${r}`);
    sheet.getCell(`H${r}`).value = "Bursar";
    ["A", "E", "H"].forEach((col) => {
      sheet.getCell(`${col}${r}`).font = { name: FONT, size: 10 };
      sheet.getCell(`${col}${r}`).alignment = { horizontal: "center" };
    });
  } else {
    [["A", "C", "Chairman"], ["D", "F", "Member"], ["G", "I", "Member"]].forEach(([from, to]) => {
      sheet.mergeCells(`${from}${r}:${to}${r}`);
      sheet.getCell(`${from}${r}`).value = "-------------------------";
      sheet.getCell(`${from}${r}`).alignment = { horizontal: "center", vertical: "bottom" };
    });
    r++;
    [["A", "C", "Chairman"], ["D", "F", "Member"], ["G", "I", "Member"]].forEach(([from, to, text]) => {
      sheet.mergeCells(`${from}${r}:${to}${r}`);
      sheet.getCell(`${from}${r}`).value = text;
      sheet.getCell(`${from}${r}`).font = { name: FONT, size: 10 };
      sheet.getCell(`${from}${r}`).alignment = { horizontal: "center" };
    });
    r++;
    sheet.mergeCells(`A${r}:I${r}`);
    sheet.getCell(`A${r}`).value = "Major Procurement Committee";
    sheet.getCell(`A${r}`).font = { name: FONT, size: 10, bold: true };
    sheet.getCell(`A${r}`).alignment = { horizontal: "center" };
  }

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="committee-report-${d.jobNumber}.xlsx"`
  );
  await workbook.xlsx.write(res);
  res.end();
}),

  getPendingForCommittee: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getPendingForCommittee(req.user);
    res.json({ data: result });
  }),
  getCommitteeHistory: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getCommitteeHistory(req.user);
  res.json({ data: result });
}),

  getCommitteeApprovalDetail: asyncHandler(async (req, res) => {
    const result = await committeeReportService.getCommitteeApprovalDetail(
      req.user,
      Number(req.params.approvalId)
    );
    res.json({ data: result });
  }),

  submitCommitteeDecision: asyncHandler(async (req, res) => {
    const { decision, notes } = req.body;
    const result = await committeeReportService.submitCommitteeDecision(
      req.user,
      Number(req.params.approvalId),
      decision,
      notes
    );
    res.json({ data: result, message: "Decision submitted successfully" });
  }),
  getCommitteeApprovedForPO: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getCommitteeApprovedForPO(req.user);
  res.json({ data: result });
}),
generatePurchaseOrders: asyncHandler(async (req, res) => {
  const result = await committeeReportService.generatePurchaseOrders(
    req.user,
    Number(req.params.jobId),
    req.body
  );
  res.status(201).json({
    data: result,
    message: "Purchase Orders generated successfully",
  });
}),
downloadPurchaseOrder: asyncHandler(async (req, res) => {
  const pos = await committeeReportRepository.getPurchaseOrdersByJob(
    Number(req.params.jobId)
  );
  if (!pos.length) {
    return res.status(404).json({ message: "No purchase orders found" });
  }

  const UNIVERSITY_VAT_NO = "409157602-2525";
  const logoBase64 = getLogoBase64();
  const FONT = "Times New Roman";
  const thin = { style: "thin" };
  const allBorders = { top: thin, left: thin, bottom: thin, right: thin };
  const fmtDate = (v) =>
    v
      ? new Date(v).toLocaleDateString("en-GB", {
          day: "2-digit", month: "short", year: "numeric",
        })
      : "";

  const workbook = new ExcelJS.Workbook();

  let logoImageId = null;
  if (logoBase64) {
    const match = logoBase64.match(/^data:image\/(\w+);base64,(.+)$/);
    if (match) {
      const ext = match[1] === "jpg" ? "jpeg" : match[1];
      logoImageId = workbook.addImage({ base64: match[2], extension: ext });
    }
  }

  for (const po of pos) {
    const items = typeof po.items === "string" ? JSON.parse(po.items) : po.items;
    const sheet = workbook.addWorksheet(po.po_number.slice(0, 31));

    sheet.columns = [
      { width: 12 }, { width: 14 }, { width: 30 },
      { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 },
    ];
    sheet.pageSetup = {
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    };

    const merge = (range, value, { size = 11, bold = false, italic = false, align = "left", wrap = false, color = null, underline = false } = {}) => {
      sheet.mergeCells(range);
      const c = sheet.getCell(range.split(":")[0]);
      c.value = value;
      c.font = { name: FONT, size, bold, italic, underline, color: color ? { argb: color } : undefined };
      c.alignment = { horizontal: align, vertical: "middle", wrapText: wrap };
      return c;
    };

    let r = 1;

    // ── Row 1-2: Order No / VAT No (left) + Logo + University name (right) ──
    merge(`A${r}:A${r}`, "Order No", { bold: true });
    merge(`B${r}:C${r}`, po.po_number, { bold: true, italic: true });
    if (logoImageId !== null) {
      sheet.addImage(logoImageId, {
        tl: { col: 3.1, row: r - 0.9 },
        ext: { width: 65, height: 65 },
      });
    }
    merge(`E${r}:G${r}`, "WAYAMBA UNIVERSITY OF SRI LANKA", { size: 14, bold: true, align: "center" });
    r++;

    merge(`A${r}:A${r}`, "VAT No", { bold: true });
    merge(`B${r}:C${r}`, UNIVERSITY_VAT_NO);
    merge(`E${r}:G${r}`, po.university_campus || "", { size: 12, bold: true, align: "center" });
    r++;

    merge(`E${r}:G${r}`, "PURCHASE ORDER FOR STORES & SERVICES", { size: 11, bold: true, align: "center" });
    r += 2;

    merge(`A${r}:G${r}`,
      `All invoices for goods supplied or services performed on this indent should be sent in duplicate direct to the bursar, Wayamba University of Sri Lanka${po.university_campus ? ", " + po.university_campus : ""}.`,
      { size: 10, wrap: true });
    r += 2;

    // ── Supplier box (left, red italic) + For Office Use box (right) ──
    const boxStartRow = r;
    merge(`A${r}:D${r}`, po.supplier_name || "", { bold: true, italic: true, color: "FFCC0000" });
    merge(`E${r}:E${r}`, "For Office Use", { bold: true, underline: true });
    r++;
    merge(`A${r}:D${r}`, po.supplier_address || "", { italic: true, color: "FFCC0000", wrap: true });
    merge(`E${r}:E${r}`, "File No", { bold: true });
    merge(`F${r}:G${r}`, `:- ${po.job_number}`);
    r++;
    merge(`A${r}:D${r}`, po.supplier_mobile ? `Tel:-${po.supplier_mobile}` : "", { italic: true, color: "FFCC0000" });
    merge(`E${r}:E${r}`, "Approval", { bold: true });
    merge(`F${r}:G${r}`, ":-");
    r++;
    merge(`A${r}:D${r}`, "", {});
    merge(`E${r}:E${r}`, "Supply committee No", { bold: true });
    merge(`F${r}:G${r}`, `:- ${po.job_number}`);
    r++;
    merge(`A${r}:D${r}`, "", {});
    merge(`E${r}:E${r}`, "Funded by", { bold: true, color: "FFCC0000" });
    merge(`F${r}:G${r}`, "", { color: "FFCC0000" });
    r++;
    merge(`A${r}:D${r}`, "", {});
    merge(`E${r}:E${r}`, "P.O Book Ref", { bold: true });
    merge(`F${r}:G${r}`, "(Page No.        )");
    r++;
    for (let br = boxStartRow; br < r; br++) {
      sheet.getCell(`A${br}`).border = { top: thin, left: thin, bottom: thin };
      sheet.getCell(`D${br}`).border = { top: thin, right: thin, bottom: thin };
      sheet.getCell(`E${br}`).border = { top: thin, left: thin, bottom: thin };
      sheet.getCell(`G${br}`).border = { top: thin, right: thin, bottom: thin };
    }
    r++;

    merge(`A${r}:G${r}`, "Please supply the under mentioned goods/ Services together with your advice to;", { size: 10 });
    r += 2;

    merge(`A${r}:G${r}`, po.requesting_office_title || "", { bold: true, italic: true, align: "center", color: "FFCC0000" });
    r++;
    merge(`A${r}:G${r}`, `Wayamba University of Sri Lanka${po.university_campus ? ", " + po.university_campus : ""}`, { bold: true, italic: true, align: "center" });
    r += 2;

    merge(`A${r}:G${r}`, `This order has the reference to your response for our quotation No :- ${po.job_number}`, { bold: true });
    r++;

    const vatRate = po.vat_percentage === null || po.vat_percentage === undefined
      ? 18
      : parseFloat(po.vat_percentage);
    const vatLabel = `${vatRate % 1 === 0 ? vatRate : vatRate.toFixed(2)}% VAT`;

    const headers = ["Item\nNo.", "Quantity", "Description of Articles", "Rate", `Unit Value with\n${vatLabel}`, `Total Value without\n${vatLabel}`, "Total with VAT\n(Rs.)"];
    headers.forEach((h, i) => {
      const cell = sheet.getCell(r, i + 1);
      cell.value = h;
      cell.font = { name: FONT, bold: true, size: 10 };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = allBorders;
    });
    sheet.getRow(r).height = 40;
    r++;

    let totalWithoutVat = 0;
    items.forEach((it, idx) => {
      const rate = parseFloat(it.unitPrice || 0);
      const qty = parseFloat(it.quantity || 1);
      const unitWithVat = rate * (1 + vatRate / 100);
      const totalNoVat = rate * qty;
      const totalWithVat = unitWithVat * qty;
      totalWithoutVat += totalNoVat;

      const rowVals = [idx + 1, qty, it.itemName, rate, unitWithVat, totalNoVat, totalWithVat];
      rowVals.forEach((v, i) => {
        const cell = sheet.getCell(r, i + 1);
        cell.value = v;
        cell.font = { name: FONT, size: 10 };
        cell.border = allBorders;
        if (i >= 3) cell.numFmt = "#,##0.00";
        cell.alignment = { vertical: "middle", wrapText: true, horizontal: i === 2 ? "left" : "center" };
      });
      r++;
    });

    merge(`C${r}:G${r}`, `Note:-01  This Item/s to be supplied within ${po.supply_days || 30} days of this order.`, { size: 9 });
    r++;
    merge(`C${r}:G${r}`, "Note:-02  If you are registered for VAT, please send a Tax Invoice and show the VAT value separately.", { size: 9 });
    if (vatRate === 0) {
      r++;
      merge(`C${r}:G${r}`, "Note:-03  This supplier is not registered for VAT, so no VAT has been added to this order.", { size: 9, italic: true });
    }
    r++;

    const vat = totalWithoutVat * (vatRate / 100);
    const totalWithVat = totalWithoutVat + vat;

    merge(`A${r}:E${r}`, `Total without ${vatLabel}`, { bold: true, align: "right" });
    sheet.getCell(`F${r}`).value = totalWithoutVat;
    sheet.getCell(`F${r}`).numFmt = "#,##0.00";
    sheet.getCell(`F${r}`).font = { name: FONT, bold: true };
    sheet.getCell(`F${r}`).border = allBorders;
    r++;

    merge(`A${r}:E${r}`, vatLabel, { bold: true, align: "right" });
    sheet.getCell(`F${r}`).value = vat;
    sheet.getCell(`F${r}`).numFmt = "#,##0.00";
    sheet.getCell(`F${r}`).font = { name: FONT, bold: true };
    sheet.getCell(`F${r}`).border = allBorders;
    r++;

    merge(`A${r}:E${r}`, "Total with VAT", { bold: true, align: "right" });
    sheet.getCell(`F${r}`).value = totalWithVat;
    sheet.getCell(`F${r}`).numFmt = "#,##0.00";
    sheet.getCell(`F${r}`).font = { name: FONT, bold: true };
    sheet.getCell(`F${r}`).border = allBorders;
    sheet.getCell(`G${r}`).value = totalWithVat;
    sheet.getCell(`G${r}`).numFmt = "#,##0.00";
    sheet.getCell(`G${r}`).font = { name: FONT, bold: true };
    sheet.getCell(`G${r}`).border = allBorders;
    r += 2;

    merge(`A${r}:B${r}`, "Delivery Location:", { bold: true });
    merge(`C${r}:D${r}`, po.delivery_location || "");
    merge(`E${r}:E${r}`, "Delivery Deadline:", { bold: true });
    merge(`F${r}:G${r}`, fmtDate(po.delivery_deadline));
    r++;
    merge(`A${r}:B${r}`, "Payment Terms:", { bold: true });
    merge(`C${r}:D${r}`, po.payment_terms || "");
    r++;
    if (po.notes) {
      merge(`A${r}:B${r}`, "Notes:", { bold: true });
      merge(`C${r}:G${r}`, po.notes, { wrap: true });
      r++;
    }
    r += 2;

    merge(`A${r}:A${r}`, "..................", {});
    merge(`C${r}:C${r}`, "..................", {});
    merge(`E${r}:E${r}`, "..................", {});
    merge(`F${r}:G${r}`, "..................", {});
    r++;
    merge(`A${r}:A${r}`, "Prepared By", { size: 9 });
    merge(`C${r}:C${r}`, "Checked By", { size: 9 });
    merge(`E${r}:E${r}`, "Purchasing Officer", { size: 9 });
    merge(`F${r}:G${r}`, "Deputy Bursar/Supplies", { size: 9 });
    r++;
    merge(`F${r}:G${r}`, fmtDate(po.created_at), { size: 9 });
    if (po.contact_phone) {
      merge(`D${r}:E${r}`, po.contact_phone, { size: 9 });
    }
    r += 2;

    merge(`A${r}:G${r}`, `Copy:- ${po.requesting_office_title || po.requesting_office || ""}`, { size: 9 });
    r++;
    merge(`A${r}:G${r}`, "If not delivered within the specified period, please inform to supplies division.", { size: 9, bold: true });
    r++;
    ["Office Copy", "Payment Copy", "File Copy", "P/O"].forEach((label) => {
      merge(`B${r}:B${r}`, label, { size: 9 });
      r++;
    });
  }

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="purchase-orders-${req.params.jobId}.xlsx"`
  );
  await workbook.xlsx.write(res);
  res.end();
}),
getCommitteeApprovedJobDetail: asyncHandler(async (req, res) => {
  const result = await committeeReportService.getCommitteeApprovedJobDetail(
    req.user,
    Number(req.params.jobId)
  );
  res.json({ data: result });
}),
};