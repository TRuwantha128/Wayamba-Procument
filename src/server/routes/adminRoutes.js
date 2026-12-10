import { Router } from "../http/router.js";
import { adminController } from "../controllers/adminController.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { authenticate } from "../middleware/auth.js";
import { adminLoginLimits } from "../middleware/rateLimit.js";
import { backupController } from "../controllers/backupController.js";
import { systemController } from "../controllers/systemController.js";

const router = Router();

const isAdmin = (req, res, next) => {
  if (!req.user?.is_admin) {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
};
// public
router.get("/item-types/public", async (req, res) => {
  try {
    const types = await adminRepository.getAllItemTypes();
    res.json({ types: types.filter((t) => t.is_active) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load this information. Please try again." });
  }
});


// ── PUBLIC routes (no auth) ───────────────────────────────────────

router.get("/catalog/public", async (req, res) => {
  try {
    const categories = await adminRepository.getPublicCatalog();
    res.json({ categories });
  } catch (err) {
    console.error("catalog/public error:", err);
    console.error(err);
    res.status(500).json({ message: "Could not load this information. Please try again." });
  }
});

router.post("/login", ...adminLoginLimits, adminController.login);

router.post("/reminders", authenticate, adminController.sendReminder);

router.get("/faculties/public", async (req, res) => {
  try {
    const faculties = await adminRepository.getAllFaculties();
    res.json({ faculties: faculties.filter((f) => f.is_active) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load this information. Please try again." });
  }
});


router.get("/roles/public", async (req, res) => {
  try {
    const roles = await adminRepository.getAllRoles();
    res.json({ roles: roles.filter((r) => r.is_active) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load this information. Please try again." });
  }
});

// Read-only feature switches. Public because the main app navbar needs to
// know whether a feature is on before the user does anything.
router.get("/settings/public", async (req, res) => {
  try {
    const settings = await adminRepository.getAllSettings();
    const map = {};
    for (const s of settings) map[s.setting_key] = s.setting_value;
    res.json({ settings: map });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Could not load this information. Please try again." });
  }
});

// ── PROTECTED routes (JWT + is_admin required) ────────────────────
router.use(authenticate, isAdmin);

// Stats
router.get("/stats",                        adminController.getStats);

// ── System settings ───────────────────────────────────────────────
router.get("/settings",                     adminController.getSettings);
router.put("/settings/:key",                adminController.updateSetting);

// Email account and file storage
router.get("/mail-settings",                systemController.getMailSettings);
router.put("/mail-settings",                systemController.saveMailSettings);
router.post("/mail-settings/test",          systemController.sendTestMail);
router.get("/push-settings",                systemController.getPushSettings);
router.put("/push-settings",                systemController.savePushSettings);
router.post("/push-settings/test",          systemController.testPushSettings);
router.get("/system-info",                  systemController.getSystemInfo);
router.post("/system-info/test-storage",    systemController.testStorage);

// Accounts
router.get("/accounts",                     adminController.getAccounts);
router.put("/accounts/:id/approve",         adminController.approveAccount);
router.put("/accounts/:id/reject",          adminController.rejectAccount);
router.put("/accounts/:id/deactivate",      adminController.deactivateAccount);
router.put("/accounts/:id/activate",        adminController.activateAccount);
router.delete("/accounts/:id",              adminController.deleteAccount);
router.post("/accounts/:id/restore",        adminController.restoreAccount);
router.post("/accounts/:id/reset-password", adminController.resetPassword);

// Password reset requests
router.get("/password-requests",            adminController.getPasswordRequests);
router.put("/password-requests/:id/dismiss", adminController.dismissPasswordRequest);

// Reminders
router.get("/reminders",                    adminController.getReminders);
router.put("/reminders/:id/dismiss",        adminController.dismissReminder);


// Faculties
router.get("/faculties",                    adminController.getFaculties);
router.post("/faculties",                   adminController.createFaculty);
router.put("/faculties/:id",                adminController.updateFaculty);
router.delete("/faculties/:id",             adminController.deleteFaculty);
// Locations
router.get("/locations",                   adminController.getLocations);
router.post("/locations",                  adminController.createLocation);
router.put("/locations/:id",               adminController.updateLocation);
router.delete("/locations/:id",            adminController.deleteLocation);
// Departments
router.post("/faculties/:id/departments",             adminController.addDepartment);
router.put("/faculties/:id/departments/:deptId",      adminController.updateDepartment);
router.delete("/faculties/:id/departments/:deptId",   adminController.deleteDepartment);

// Roles
router.get("/roles",                        adminController.getRoles);
router.post("/roles",                       adminController.createRole);
router.put("/roles/:id",                    adminController.updateRole);
router.delete("/roles/:id",                 adminController.deleteRole);
router.get("/roles/trash",                  adminController.getDeletedRoles);
router.post("/roles/:id/restore",           adminController.restoreRole);
router.delete("/roles/:id/permanent",       adminController.permanentlyDeleteRole);

// Item Types
router.get("/item-types",                   adminController.getItemTypes);
router.post("/item-types",                  adminController.createItemType);
router.put("/item-types/:id",               adminController.updateItemType);
router.delete("/item-types/:id",            adminController.deleteItemType);

// Workflow routing
router.get("/workflows",                    adminController.getWorkflows);
router.post("/workflows",                   adminController.upsertWorkflow);
router.delete("/workflows/:id",             adminController.deleteWorkflow);

// Item Catalog
router.get("/catalog",                                  adminController.getCategories);
router.post("/catalog",                                 adminController.createCategory);
router.put("/catalog/:id",                              adminController.updateCategory);
router.delete("/catalog/:id",                           adminController.deleteCategory);
router.post("/catalog/:categoryId/items",               adminController.addCategoryItem);
router.put("/catalog/:categoryId/items/:itemId",        adminController.updateCategoryItem);
router.delete("/catalog/:categoryId/items/:itemId",     adminController.deleteCategoryItem);

// Item Type Approver Routing
router.get("/item-type-approvers",                      adminController.getItemTypeApprovers);
router.post("/item-type-approvers",                     adminController.createItemTypeApprover);
router.put("/item-type-approvers/:id",                  adminController.updateItemTypeApprover);

// All requests (read-only)
router.get("/requests",                     adminController.getAllRequests);
router.get("/requests/:id",                 adminController.getRequestDetail);

// Audit log
router.get("/audit-log",                    adminController.getAuditLog);

// Backup & recovery (status only; the web app never runs shell commands)
router.get("/backups",                      backupController.status);
router.post("/backups/request",             backupController.request);
router.post("/backups/request/:id/cancel",  backupController.cancel);
router.get("/backups/schedule",             backupController.schedule);
router.put("/backups/schedule",             backupController.updateSchedule);
router.get("/custom-workflows", adminController.getCustomWorkflows);
router.post("/custom-workflows", adminController.saveCustomWorkflow);
router.delete("/custom-workflows/:id", adminController.deleteCustomWorkflow);

// Request Number Configs
router.get("/request-number-configs",                        adminController.getRequestNumberConfigs);
router.get("/request-number-configs/requester/:requesterId", adminController.getRequestNumberConfigsByRequester);
router.post("/request-number-configs",                       adminController.saveRequestNumberConfig);
router.delete("/request-number-configs/:id",                 adminController.deleteRequestNumberConfig);
export default router;