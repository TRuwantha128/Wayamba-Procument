import { Router } from "../http/router.js";
import { approvalController } from "../controllers/approvalController.js";
import { authenticate } from "../middleware/auth.js";


const router = Router();

router.use(authenticate);
router.get("/mine/pending", approvalController.myPending);
router.post("/:requestId/select-approvers", approvalController.selectApprovers);
router.post("/:requestId/decision", approvalController.decide);
router.get("/:requestId/rejection-reason", approvalController.getRejectionReason);

router.post("/:requestId/decision-type", approvalController.decideType);
router.get("/mine/history", approvalController.myHistory);
export default router;