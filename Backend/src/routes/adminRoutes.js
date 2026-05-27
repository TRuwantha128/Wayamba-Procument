import { Router } from "express";
import { adminController } from "../controllers/adminController.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const isAdmin = (req, res, next) => {
  if (!req.user?.is_admin) {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
};

// Public: admin login (no token needed)
router.post("/login", adminController.login);

// Public: any logged-in user can send a reminder to admin
router.post("/reminders", authenticate, adminController.sendReminder);

// Public: for registration page (no auth needed)
router.get("/faculties/public", async (req, res) => {
  const faculties = await adminRepository.getAllFaculties();
  res.json({ faculties: faculties.filter((f) => f.is_active) });
});

router.get("/roles/public", async (req, res) => {
  const roles = await adminRepository.getAllRoles();
  res.json({ roles: roles.filter((r) => r.is_active) });
});

// All routes below require valid JWT + is_admin = true
router.use(authenticate, isAdmin);

// Stats
router.get("/stats", adminController.getStats);

// Accounts
router.get("/accounts",                     adminController.getAccounts);
router.put("/accounts/:id/approve",         adminController.approveAccount);
router.put("/accounts/:id/reject",          adminController.rejectAccount);
router.put("/accounts/:id/deactivate",      adminController.deactivateAccount);
router.put("/accounts/:id/activate",        adminController.activateAccount);

// Reminders
router.get("/reminders",                    adminController.getReminders);
router.put("/reminders/:id/dismiss",        adminController.dismissReminder);

// Faculties
router.get("/faculties",                    adminController.getFaculties);
router.post("/faculties",                   adminController.createFaculty);
router.put("/faculties/:id",                adminController.updateFaculty);
// Departments

router.post("/faculties/:id/departments",             adminController.addDepartment);
router.put("/faculties/:id/departments/:deptId",      adminController.updateDepartment);
router.delete("/faculties/:id/departments/:deptId",   adminController.deleteDepartment);
// Roles
router.get("/roles",                        adminController.getRoles);
router.post("/roles",                       adminController.createRole);
router.put("/roles/:id",                    adminController.updateRole);

// Workflow routing
router.get("/workflows",                    adminController.getWorkflows);
router.post("/workflows",                   adminController.upsertWorkflow);
router.delete("/workflows/:id",             adminController.deleteWorkflow);

// All requests (read-only admin view)
router.get("/requests",                     adminController.getAllRequests);

// Audit log
router.get("/audit-log",                    adminController.getAuditLog);

export default router;