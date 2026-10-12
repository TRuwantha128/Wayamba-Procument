import { repeatOrderService } from "../services/repeatOrderService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildCommitteeWorkbook } from "../utils/committeeReportExcel.js";

export const repeatOrderController = {
  candidates: asyncHandler(async (req, res) => {
    const ids = String(req.query.itemIds || "").split(",").filter(Boolean);
    res.json(await repeatOrderService.candidates(req.user, ids));
  }),

  create: asyncHandler(async (req, res) => {
    res.status(201).json(await repeatOrderService.create(req.user, req.body || {}));
  }),

  list: asyncHandler(async (req, res) => {
    res.json(await repeatOrderService.list(req.user));
  }),

  report: asyncHandler(async (req, res) => {
    const data = await repeatOrderService.report(req.user, Number(req.params.jobId));
    const workbook = buildCommitteeWorkbook(data, "REPEAT");
    const name = `repeat-committee-report-${data.jobNumber}.xlsx`.replace(/[^\w.-]+/g, "_");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    await workbook.xlsx.write(res);
    res.end();
  }),

  decide: asyncHandler(async (req, res) => {
    res.json(await repeatOrderService.decide(req.user, req.params.jobId, req.body || {}));
  }),
};
