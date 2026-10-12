import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import { addPurchaseOrderSheet } from "../utils/purchaseOrderExcel.js";
import { getLogoBase64 } from "./committeeReportController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { sendStoredFile } from "../utils/sendStoredFile.js";
import { urgentProcurementService as service } from "../services/urgentProcurementService.js";

const id = (req) => Number(req.params.requestId);

export const urgentProcurementController = {
  queue: asyncHandler(async (req, res) => {
    res.json({ data: await service.queue(req.user) });
  }),
  assigned: asyncHandler(async (req, res) => {
    res.json({ data: await service.assigned(req.user) });
  }),
  get: asyncHandler(async (req, res) => {
    res.json({ data: await service.get(req.user, id(req)) });
  }),
  saveQuotation: asyncHandler(async (req, res) => {
    res.json({ data: await service.saveQuotation(req.user, id(req), req.body, req.files || []) });
  }),
  registerSupplier: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.registerSupplier(req.user, id(req), req.body) });
  }),
  saveDelivery: asyncHandler(async (req, res) => {
    res.json({ data: await service.saveDelivery(req.user, id(req), req.body, req.files || []) });
  }),
  confirmReceipt: asyncHandler(async (req, res) => {
    res.json({ data: await service.confirmReceipt(req.user, id(req)) });
  }),
  assignClerk: asyncHandler(async (req, res) => {
    res.json({ data: await service.assignClerk(req.user, id(req), req.body) });
  }),
  submit: asyncHandler(async (req, res) => {
    res.json({ data: await service.submit(req.user, id(req)) });
  }),
  returnToRequester: asyncHandler(async (req, res) => {
    res.json({ data: await service.returnToRequester(req.user, id(req), req.body) });
  }),
  generatePo: asyncHandler(async (req, res) => {
    res.json({ data: await service.generatePo(req.user, id(req), req.body, req.files || []) });
  }),
  downloadPo: asyncHandler(async (req, res) => {
    const po = await service.purchaseOrderDocument(req.user, id(req));
    const workbook = new ExcelJS.Workbook();
    let logoImageId = null;
    const logo = getLogoBase64();
    const match = logo ? logo.match(/^data:image\/(\w+);base64,(.+)$/) : null;
    if (match) logoImageId = workbook.addImage({ base64: match[2], extension: match[1] === "jpg" ? "jpeg" : match[1] });
    addPurchaseOrderSheet(workbook, po, logoImageId);
    const name = `Purchase-Order-${po.po_number}.xlsx`.replace(/[^\w.-]+/g, "_");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    await workbook.xlsx.write(res);
    res.end();
  }),
  voucherDraft: asyncHandler(async (req, res) => {
    res.json({ data: await service.voucherDraft(req.user, id(req)) });
  }),
  createVoucher: asyncHandler(async (req, res) => {
    res.status(201).json({ data: await service.createVoucher(req.user, id(req), req.body) });
  }),
  complete: asyncHandler(async (req, res) => {
    res.json({ data: await service.complete(req.user, id(req)) });
  }),
  download: asyncHandler(async (req, res) => {
    const file = await service.fileForDownload(req.user, Number(req.params.fileId));
    if (!fs.existsSync(file.file_path)) throw new ApiError(404, "File not found on server");
    sendStoredFile(res, file.file_path, file.original_name, req.query.download === "1");
  }),
  removeFile: asyncHandler(async (req, res) => {
    res.json({ data: await service.removeFile(req.user, Number(req.params.fileId)) });
  }),
};
