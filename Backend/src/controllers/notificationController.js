import { notificationService } from "../services/notificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";

export const notificationController = {
  mine: asyncHandler(async (req, res) => {
    const result = await notificationService.list(req.user, {
      limit: req.query.limit,
      before: req.query.before,
      unreadOnly: req.query.unread === "true",
      category: req.query.category,
    });
    res.json(result);
  }),

  summary: asyncHandler(async (req, res) => {
    const result = await notificationService.summary(req.user);
    res.json(result);
  }),

  open: asyncHandler(async (req, res) => {
    const result = await notificationService.open(req.user, Number(req.params.id));
    if (!result) throw new ApiError(404, "Notification not found");
    res.json(result);
  }),

  markRead: asyncHandler(async (req, res) => {
    const result = await notificationService.markRead(req.user.id, Number(req.params.id));
    res.json(result);
  }),

  markUnread: asyncHandler(async (req, res) => {
    const result = await notificationService.markUnread(req.user.id, Number(req.params.id));
    res.json(result);
  }),

  markAllRead: asyncHandler(async (req, res) => {
    const result = await notificationService.markAllRead(req.user.id);
    res.json(result);
  }),

  remove: asyncHandler(async (req, res) => {
    const result = await notificationService.remove(req.user.id, Number(req.params.id));
    res.json(result);
  }),
};
