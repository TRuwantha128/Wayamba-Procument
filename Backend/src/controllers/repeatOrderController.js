import { repeatOrderService } from "../services/repeatOrderService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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

  decide: asyncHandler(async (req, res) => {
    res.json(await repeatOrderService.decide(req.user, req.params.jobId, req.body || {}));
  }),
};
