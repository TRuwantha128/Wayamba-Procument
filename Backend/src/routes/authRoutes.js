import { Router } from "express";
import { authController } from "../controllers/authController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/me", authenticate, authController.me);
router.get("/users", authenticate, authController.usersByRole);
router.get("/users/by-role/:role", authenticate, authController.usersByRoleName);
router.get("/users/tec-eligible", authenticate, authController.tecEligibleUsers);
router.get("/users/committee-eligible", authenticate, authController.committeeEligibleUsers);
router.get("/my-permissions", authenticate, authController.myPermissions);
router.post("/register-assistant", authenticate, authController.registerAssistant);
router.get("/manage-assistants", authenticate, authController.listManageAssistants);
export default router;