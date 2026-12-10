import { Router } from "../http/router.js";
import { mppController } from "../controllers/mppController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);
router.get("/status", mppController.getStatus);
router.post("/allocation", mppController.setAllocation);
export default router;