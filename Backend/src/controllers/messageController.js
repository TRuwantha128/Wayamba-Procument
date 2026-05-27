import { messageService } from "../services/messageService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const messageController = {
  send: asyncHandler(async (req, res) => {
    const data = await messageService.send(
      req.user.id,
      Number(req.params.userId),
      req.body.content,
    );
    res.json({ data });
  }),

  getConversation: asyncHandler(async (req, res) => {
    const data = await messageService.getConversation(
      req.user.id,
      Number(req.params.userId),
    );
    res.json({ data });
  }),

  getConversationList: asyncHandler(async (req, res) => {
    const data = await messageService.getConversationList(req.user.id);
    res.json({ data });
  }),

  getTotalUnread: asyncHandler(async (req, res) => {
    const count = await messageService.getTotalUnread(req.user.id);
    res.json({ data: { count } });
  }),

  getAllUsers: asyncHandler(async (req, res) => {
    const data = await messageService.getAllUsers(req.user.id);
    res.json({ data });
  }),
};