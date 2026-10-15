import { quotationService } from "../services/Quotationservice.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import fs from "fs";
import { removeStoredFile } from "../utils/storage.js";

export const quotationController = {
  getSchedule: asyncHandler(async (req, res) => {
    await quotationService.assertJobAccess(req.user, Number(req.params.jobId));
    const data = await quotationService.getSchedule(Number(req.params.jobId));
    res.json(data);
  }),

  saveQuotationEntry: asyncHandler(async (req, res) => {
    const { jobId, supplierId } = req.params;
    try {
      await quotationService.assertJobAccess(req.user, Number(jobId), true);
    } catch (err) {
      (req.files || []).forEach((f) => removeStoredFile(f.path));
      throw err;
    }
    const { quotationReceived, quotedPrice, submissionDate, evaluationResult, itemPrices } = req.body;
    const files = req.files || [];

    let parsedItemPrices = [];
    if (itemPrices) {
      try {
        parsedItemPrices = typeof itemPrices === "string" ? JSON.parse(itemPrices) : itemPrices;
      } catch {
        parsedItemPrices = [];
      }
    }

    console.log("saveQuotationEntry called", { jobId, supplierId, body: req.body });
const result = await quotationService.saveQuotationEntry(
      Number(jobId),
      Number(supplierId),
      {
        quotationReceived: quotationReceived === "true" || quotationReceived === true,
        quotedPrice,
        submissionDate,
        evaluationResult,
        itemPrices: parsedItemPrices,
      },
      files
    );
    res.json(result);
  }),

  addWinner: asyncHandler(async (req, res) => {
    const { jobId } = req.params;
    await quotationService.assertJobAccess(req.user, Number(jobId), true);
    const { supplierId } = req.body;
    const result = await quotationService.addWinner(Number(jobId), Number(supplierId), req.user.id);
    res.json(result);
  }),


  removeWinner: asyncHandler(async (req, res) => {
    const { jobId, supplierId } = req.params;
    await quotationService.assertJobAccess(req.user, Number(jobId), true);
    await quotationService.removeWinner(Number(jobId), Number(supplierId));
    res.json({ success: true });
  }),

  downloadExcel: asyncHandler(async (req, res) => {
  await quotationService.assertJobAccess(req.user, Number(req.params.jobId));
  try {
    const filePath = await quotationService.generateExcel(Number(req.params.jobId));
    const filename = `procurement_schedule_job_${req.params.jobId}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
    fileStream.on("end", () => fs.unlink(filePath, () => {}));
    fileStream.on("error", (err) => {
      console.error("Stream error:", err);
      if (!res.headersSent) res.status(500).json({ message: "Failed to stream file" });
    });
  } catch (err) {
    console.error("generateExcel error:", err); // <-- check backend terminal for real error
    res.status(500).json({ message: "Failed to generate Excel" });
  }
}),

  deleteDocument: asyncHandler(async (req, res) => {
    const { jobId, docId } = req.params;
    await quotationService.assertJobAccess(req.user, Number(jobId), true);
    const result = await quotationService.deleteDocument(Number(jobId), Number(docId));
    res.json(result);
  }),

  serveDocument: asyncHandler(async (req, res) => {
    await quotationService.serveDocument(req.user, Number(req.params.docId), res);
  }),
   getSupplierDocuments: asyncHandler(async (req, res) => {
    const { jobId, supplierId } = req.params;
    await quotationService.assertJobAccess(req.user, Number(jobId));
    const docs = await quotationService.getSupplierDocuments(
      Number(jobId),
      Number(supplierId)
    );
    res.json({ data: docs });
  }),
};