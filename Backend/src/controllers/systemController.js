import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { mailService } from "../services/mailService.js";
import { supplierPushService } from "../services/supplierPushService.js";
import { storageInfo, testStorage } from "../utils/storage.js";
import { adminRepository } from "../repositories/adminRepository.js";

export const systemController = {
  getMailSettings: asyncHandler(async (_req, res) => {
    res.json({ settings: await mailService.getSettings() });
  }),

  saveMailSettings: asyncHandler(async (req, res) => {
    res.json({ settings: await mailService.saveSettings(req.user, req.body) });
  }),

  sendTestMail: asyncHandler(async (req, res) => {
    res.json(await mailService.sendTest(req.user, req.body?.to));
  }),

  getPushSettings: asyncHandler(async (_req, res) => {
    res.json({ settings: await supplierPushService.getSettings() });
  }),

  savePushSettings: asyncHandler(async (req, res) => {
    res.json({ settings: await supplierPushService.saveSettings(req.user, req.body) });
  }),

  testPushSettings: asyncHandler(async (req, res) => {
    res.json(await supplierPushService.testFirebase(req.user));
  }),

  getSystemInfo: asyncHandler(async (_req, res) => {
    res.json({
      storage: storageInfo(),
      node: process.version,
      timezone: process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }),

  testStorage: asyncHandler(async (req, res) => {
    try {
      const result = await testStorage();
      await adminRepository.logAction(req.user?.id || null, "STORAGE_TESTED", "storage", null, { driver: result.driver });
      res.json(result);
    } catch (err) {
      throw new ApiError(400, `Storage test failed: ${err.message}`);
    }
  }),
};
