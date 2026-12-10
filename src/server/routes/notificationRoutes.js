import { Router } from "../http/router.js";
import { notificationController } from "../controllers/notificationController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.get("/", notificationController.mine);
router.get("/summary", notificationController.summary);
router.patch("/read-all", notificationController.markAllRead);
router.post("/:id/open", notificationController.open);
router.patch("/:id/read", notificationController.markRead);
router.patch("/:id/unread", notificationController.markUnread);
router.delete("/:id", notificationController.remove);

export default router;
