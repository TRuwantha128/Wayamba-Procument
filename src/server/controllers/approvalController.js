import { approvalService } from "../services/approvalService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const approvalController = {
  selectApprovers: asyncHandler(async (req, res) => {
    const data = await approvalService.selectApprovers(
      req.user,
      Number(req.params.requestId),
      req.body,
    );
    res.json(data);
  }),

  decide: asyncHandler(async (req, res) => {
    const data = await approvalService.decide(
      req.user,
      Number(req.params.requestId),
      req.body,
    );
    res.json(data);
  }),

  myPending: asyncHandler(async (req, res) => {
    const rows = await approvalService.myPending(req.user.id);
    res.json(rows);
  }),
  getRejectionReason: asyncHandler(async (req, res) => {
  const data = await approvalService.getRejectionReason(
    Number(req.params.requestId)
  );
  res.json({ data });
}),
decideType: asyncHandler(async (req, res) => {
  const data = await approvalService.decideTypeApproval(
    req.user,
    Number(req.params.requestId),
    req.body,
  );
  res.json(data);
}),
myHistory: asyncHandler(async (req, res) => {
  const rows = await approvalService.myHistory(req.user.id);
  res.json(rows);
}),
};