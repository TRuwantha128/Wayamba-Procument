import { committeeReportService } from "../services/committeeReportService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";
import ExcelJS from "exceljs";
import { buildCommitteeWorkbook } from "../utils/committeeReportExcel.js";
import { addPurchaseOrderSheet } from "../utils/purchaseOrderExcel.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const getLogoBase64 = () => {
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
  const workbook = buildCommitteeWorkbook(d, d.committeeType === "MAJOR" ? "MAJOR" : "MINOR");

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

  const logoBase64 = getLogoBase64();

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
    addPurchaseOrderSheet(workbook, po, logoImageId);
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