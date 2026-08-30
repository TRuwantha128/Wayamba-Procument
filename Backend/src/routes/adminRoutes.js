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
// public
router.get("/item-types/public", async (req, res) => {
  try {
    const types = await adminRepository.getAllItemTypes();
    res.json({ types: types.filter((t) => t.is_active) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


// ── PUBLIC routes (no auth) ───────────────────────────────────────

router.get("/catalog/public", async (req, res) => {
  try {
    const categories = await adminRepository.getPublicCatalog();
    res.json({ categories });
  } catch (err) {
    console.error("catalog/public error:", err);
    res.status(500).json({ message: err.message });
  }
});

router.post("/login", adminController.login);

router.post("/reminders", authenticate, adminController.sendReminder);

router.get("/faculties/public", async (req, res) => {
  try {
    const faculties = await adminRepository.getAllFaculties();
    res.json({ faculties: faculties.filter((f) => f.is_active) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


router.get("/roles/public", async (req, res) => {
  try {
    const roles = await adminRepository.getAllRoles();
    res.json({ roles: roles.filter((r) => r.is_active) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── PROTECTED routes (JWT + is_admin required) ────────────────────
router.use(authenticate, isAdmin);

// Stats
router.get("/stats",                        adminController.getStats);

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

// Item Types
router.get("/item-types",                   adminController.getItemTypes);
router.post("/item-types",                  adminController.createItemType);
router.put("/item-types/:id",               adminController.updateItemType);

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

// Audit log
router.get("/audit-log",                    adminController.getAuditLog);
router.get("/custom-workflows", adminController.getCustomWorkflows);
router.post("/custom-workflows", adminController.saveCustomWorkflow);
router.delete("/custom-workflows/:id", adminController.deleteCustomWorkflow);

// Request Number Configs
router.get("/request-number-configs",                        adminController.getRequestNumberConfigs);
router.get("/request-number-configs/requester/:requesterId", adminController.getRequestNumberConfigsByRequester);
router.post("/request-number-configs",                       adminController.saveRequestNumberConfig);
router.delete("/request-number-configs/:id",                 adminController.deleteRequestNumberConfig);
export default router;