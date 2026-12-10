import { Router } from "../http/router.js";
import { specificationController } from "../controllers/specificationController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.post("/:requestId/review", specificationController.review);

router.post("/:requestId/feedback", specificationController.submitFeedback);

router.post("/:requestId/approve", specificationController.approveFeedback);

router.post(
  "/:requestId/requester-confirmation",
  specificationController.requesterConfirm,
);

router.get("/:requestId/feedback", specificationController.getFeedback);

router.get("/:requestId/feedback-history", specificationController.getFeedbackHistory);

export default router;