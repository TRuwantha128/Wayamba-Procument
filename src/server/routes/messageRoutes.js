import { Router } from "../http/router.js";
import { messageController } from "../controllers/messageController.js";
import { authenticate } from "../middleware/auth.js";
import { adminRepository } from "../repositories/adminRepository.js";

const router = Router();

// Hiding the icon in the navbar is cosmetic — the API has to refuse too,
// otherwise a saved URL or an old tab can still send messages.
const messagingEnabled = async (req, res, next) => {
  try {
    const value = await adminRepository.getSetting("messaging_enabled");
    if (value === "false") {
      return res.status(403).json({ message: "Messaging is currently disabled by the administrator" });
    }
  } catch {
    // If the setting can't be read, fail open so messaging isn't lost
    // because of an unrelated database problem.
  }
  return next();
};

router.use(authenticate);
router.use(messagingEnabled);
router.get("/users", messageController.getAllUsers);
router.get("/unread-count", messageController.getTotalUnread);
router.get("/conversations", messageController.getConversationList);
router.get("/conversations/:userId", messageController.getConversation);
router.post("/conversations/:userId", messageController.send);

export default router;