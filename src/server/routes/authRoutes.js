import { Router } from "../http/router.js";
import { authController } from "../controllers/authController.js";
import { authenticate } from "../middleware/auth.js";
import { loginLimits, forgotPasswordLimit, registerLimit } from "../middleware/rateLimit.js";

const router = Router();

router.post("/register", registerLimit, authController.register);
router.post("/login", ...loginLimits, authController.login);
router.post("/forgot-password", forgotPasswordLimit, authController.forgotPassword);
router.post("/change-password", authenticate, authController.changePassword);
router.get("/me", authenticate, authController.me);
router.get("/users", authenticate, authController.usersByRole);
router.get("/users/by-role/:role", authenticate, authController.usersByRoleName);
router.get("/users/tec-eligible", authenticate, authController.tecEligibleUsers);
router.get("/users/committee-eligible", authenticate, authController.committeeEligibleUsers);
router.get("/my-permissions", authenticate, authController.myPermissions);
router.post("/register-assistant", authenticate, authController.registerAssistant);
router.get("/manage-assistants", authenticate, authController.listManageAssistants);
router.patch("/manage-assistants/:id/status", authenticate, authController.setManageAssistantStatus);
router.delete("/manage-assistants/:id", authenticate, authController.deleteManageAssistant);
export default router;