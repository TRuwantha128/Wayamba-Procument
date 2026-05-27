import { Router } from "express";
import { messageController } from "../controllers/messageController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.get("/users", messageController.getAllUsers);
router.get("/unread-count", messageController.getTotalUnread);
router.get("/conversations", messageController.getConversationList);
router.get("/conversations/:userId", messageController.getConversation);
router.post("/conversations/:userId", messageController.send);

export default router;