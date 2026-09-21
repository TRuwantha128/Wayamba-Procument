import { asyncHandler } from "../utils/asyncHandler.js";
import { backupService } from "../services/backupService.js";

export const backupController = {
  status: asyncHandler(async (req, res) => {
    res.json(await backupService.status());
  }),
  schedule: asyncHandler(async (req, res) => {
    res.json({ schedule: await backupService.getSchedule() });
  }),
  updateSchedule: asyncHandler(async (req, res) => {
    res.json({ schedule: await backupService.updateSchedule(req.user, req.body || {}) });
  }),
  cancel: asyncHandler(async (req, res) => {
    res.json({ request: await backupService.cancelRequest(req.user, req.params.id) });
  }),
  request: asyncHandler(async (req, res) => {
    const request = await backupService.requestBackup(req.user);
    res.status(202).json({ request });
  }),
};
