import { notificationService } from "../services/notificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const notificationController = {
  mine: asyncHandler(async (req, res) => {
    const notifications = await notificationService.myNotifications(req.user.id);
    res.json(notifications);
  }),

  markRead: asyncHandler(async (req, res) => {
    const result = await notificationService.markRead(req.user.id, Number(req.params.id));
    res.json(result);
  }),

  markAllRead: asyncHandler(async (req, res) => {
    const result = await notificationService.markAllRead(req.user.id);
    res.json(result);
  }),
};