import fs from "fs";
import path from "path";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { urgentProcurementService as service } from "../services/urgentProcurementService.js";

const id = (req) => Number(req.params.requestId);

export const urgentProcurementController = {
  queue: asyncHandler(async (req, res) => {
    res.json({ data: await service.queue(req.user) });
  }),
  get: asyncHandler(async (req, res) => {
    res.json({ data: await service.get(req.user, id(req)) });
  }),
  saveQuotation: asyncHandler(async (req, res) => {
    res.json({ data: await service.saveQuotation(req.user, id(req), req.body, req.files || []) });
  }),
  saveDelivery: asyncHandler(async (req, res) => {
    res.json({ data: await service.saveDelivery(req.user, id(req), req.body, req.files || []) });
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
  complete: asyncHandler(async (req, res) => {
    res.json({ data: await service.complete(req.user, id(req)) });
  }),
  download: asyncHandler(async (req, res) => {
    const file = await service.fileForDownload(req.user, Number(req.params.fileId));
    if (!fs.existsSync(file.file_path)) throw new ApiError(404, "File not found on server");
    if (file.file_type) res.setHeader("Content-Type", file.file_type);
    const disposition = req.query.download === "1" ? "attachment" : "inline";
    res.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(file.original_name)}"`);
    res.sendFile(path.resolve(file.file_path));
  }),
  removeFile: asyncHandler(async (req, res) => {
    res.json({ data: await service.removeFile(req.user, Number(req.params.fileId)) });
  }),
};
