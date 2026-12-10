import { specificationService } from "../services/specificationService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const specificationController = {
  review: asyncHandler(async (req, res) => {
    const data = await specificationService.reviewSpecification(
      req.user,
      Number(req.params.requestId),
      req.body,
    );
    res.json(data);
  }),

  submitFeedback: asyncHandler(async (req, res) => {
    const data = await specificationService.submitFeedback(
      req.user,
      Number(req.params.requestId),
      req.body,
    );
    res.status(201).json(data);
  }),

  approveFeedback: asyncHandler(async (req, res) => {
    const data = await specificationService.approveFeedback(
      req.user,
      Number(req.params.requestId),
    );
    res.json(data);
  }),

  requesterConfirm: asyncHandler(async (req, res) => {
    const data = await specificationService.requesterConfirmation(
      req.user,
      Number(req.params.requestId),
      req.body,
    );
    res.json(data);
  }),

  getFeedback: asyncHandler(async (req, res) => {
    const data = await specificationService.getFeedback(
      req.user,
      Number(req.params.requestId),
    );
    res.json(data);
  }),

  getFeedbackHistory: asyncHandler(async (req, res) => {
    const data = await specificationService.getFeedbackHistory(
      req.user,
      Number(req.params.requestId),
    );
    res.json(data);
  }),
};