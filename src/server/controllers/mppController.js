import { mppService } from "../services/mppService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const mppController = {
  getStatus: asyncHandler(async (req, res) => {
    const data = await mppService.getStatus();
    res.json({ data });
  }),

  setAllocation: asyncHandler(async (req, res) => {
    const allocation = await mppService.setAllocation(req.user, req.body.totalAmount);
    res.json({ allocation });
  }),
};