import { Router } from "../http/router.js";
import { budgetController } from "../controllers/budgetController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

router.get("/meta", budgetController.meta);
router.get("/mine", budgetController.mine);
router.get("/check", budgetController.check);
router.get("/flags", budgetController.flags);
router.get("/report", budgetController.report);
router.get("/request/:requestId", budgetController.forRequest);
router.get("/accounts", budgetController.accounts);
router.put("/settings", budgetController.updateSettings);
router.post("/years/reset", budgetController.reset);
router.get("/", budgetController.list);
router.post("/", budgetController.create);
router.put("/:id", budgetController.update);
router.delete("/:id", budgetController.remove);
router.get("/:id/commitments", budgetController.commitments);

export default router;
