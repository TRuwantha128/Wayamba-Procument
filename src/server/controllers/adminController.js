  import { adminService } from "../services/adminService.js";
  import { adminRepository } from "../repositories/adminRepository.js";
  import { asyncHandler } from "../utils/asyncHandler.js";
  import { ApiError } from "../utils/apiError.js";

  export const adminController = {
    // ── Auth ──────────────────────────────────────────────────────────

    login: asyncHandler(async (req, res) => {
      const data = await adminService.login(req.body.email, req.body.password);
      res.json(data);
    }),

    // ── Stats ─────────────────────────────────────────────────────────

    getStats: asyncHandler(async (req, res) => {
      const stats = await adminRepository.getStats();
      res.json(stats);
    }),

    // ── User Accounts ─────────────────────────────────────────────────

    getAccounts: asyncHandler(async (req, res) => {
      const { status } = req.query;
      const accounts = await adminRepository.findAllUsers(status || null);
      res.json({ accounts });
    }),

    approveAccount: asyncHandler(async (req, res) => {
      const user = await adminService.approveAccount(req.user.id, req.params.id);
      res.json({ message: "Account approved", user });
    }),

    rejectAccount: asyncHandler(async (req, res) => {
      const user = await adminService.rejectAccount(req.user.id, req.params.id);
      res.json({ message: "Account rejected", user });
    }),

    deactivateAccount: asyncHandler(async (req, res) => {
      const user = await adminService.deactivateAccount(req.user.id, req.params.id);
      res.json({ message: "Account deactivated", user });
    }),

    activateAccount: asyncHandler(async (req, res) => {
      const user = await adminService.activateAccount(req.user.id, req.params.id);
      res.json({ message: "Account activated", user });
    }),

    deleteAccount: asyncHandler(async (req, res) => {
      const result = await adminService.deleteAccount(req.user.id, req.params.id);
      res.json({ message: "Account deleted", ...result });
    }),

    restoreAccount: asyncHandler(async (req, res) => {
      const user = await adminService.restoreAccount(req.user.id, req.params.id);
      res.json({ message: "Account restored", user });
    }),

    resetPassword: asyncHandler(async (req, res) => {
      const data = await adminService.resetPassword(req.user.id, req.params.id);
      res.json({ message: "Password reset", ...data });
    }),

    getPasswordRequests: asyncHandler(async (req, res) => {
      const requests = await adminRepository.getPasswordResetRequests();
      res.json({ requests });
    }),

    dismissPasswordRequest: asyncHandler(async (req, res) => {
      await adminService.dismissPasswordRequest(req.user.id, req.params.id);
      res.json({ message: "Request dismissed" });
    }),

    // ── Reminders ─────────────────────────────────────────────────────

    getReminders: asyncHandler(async (req, res) => {
      const reminders = await adminRepository.getReminders();
      res.json({ reminders });
    }),

    sendReminder: asyncHandler(async (req, res) => {
      const { message } = req.body;
      await adminRepository.createReminder(
        req.user.id,
        message || "Please approve my account"
      );
      res.json({ message: "Reminder sent to admin" });
    }),

    dismissReminder: asyncHandler(async (req, res) => {
      await adminRepository.dismissReminder(req.params.id);
      res.json({ message: "Reminder dismissed" });
    }),

    // ── Faculties ─────────────────────────────────────────────────────

    getFaculties: asyncHandler(async (req, res) => {
      const faculties = await adminRepository.getAllFaculties();
      res.json({ faculties });
    }),

    createFaculty: asyncHandler(async (req, res) => {
      const { name, location, departments } = req.body;
      if (!name) return res.status(400).json({ message: "Faculty name required" });
      const faculty = await adminRepository.createFaculty(name, location, departments);
      await adminRepository.logAction(req.user.id, "CREATE_FACULTY", "faculty", faculty.id, { name });
      res.status(201).json({ faculty });
    }),

    updateFaculty: asyncHandler(async (req, res) => {
      const { name, location, is_active, departments } = req.body;
      const faculty = await adminRepository.updateFaculty(req.params.id, name, location, is_active, departments);
      await adminRepository.logAction(req.user.id, "UPDATE_FACULTY", "faculty", faculty.id, { name });
      res.json({ faculty });
    }),
  deleteFaculty: asyncHandler(async (req, res) => {
      const faculty = await adminRepository.deleteFaculty(req.params.id);
      if (!faculty) return res.status(404).json({ message: "Faculty not found" });
      await adminRepository.logAction(req.user.id, "DELETE_FACULTY", "faculty", req.params.id, { name: faculty.name });
      res.json({ message: "Faculty deleted" });
    }),
    getLocations: asyncHandler(async (req, res) => {
      const locations = await adminRepository.getAllLocations();
      res.json({ locations });
    }),

    createLocation: asyncHandler(async (req, res) => {
      const { name } = req.body;
      if (!name) return res.status(400).json({ message: "Location name required" });
      const location = await adminRepository.createLocation(name);
      await adminRepository.logAction(req.user.id, "CREATE_LOCATION", "location", location.id, { name });
      res.status(201).json({ location });
    }),

    updateLocation: asyncHandler(async (req, res) => {
      const { name, is_active } = req.body;
      const location = await adminRepository.updateLocation(req.params.id, name, is_active);
      await adminRepository.logAction(req.user.id, "UPDATE_LOCATION", "location", location.id, { name });
      res.json({ location });
    }),

    deleteLocation: asyncHandler(async (req, res) => {
      const usedBy = await adminRepository.getRolesUsingLocation(req.params.id);
      if (usedBy.length > 0) {
        const names = usedBy.map((r) => (r.deleted_at ? `${r.display_name} (in Trash)` : r.display_name)).join(", ");
        throw new ApiError(400, `This location is used by these roles: ${names}. Change their location or delete them permanently first, or set this location to Inactive instead.`);
      }
      await adminRepository.deleteLocation(req.params.id);
      await adminRepository.logAction(req.user.id, "DELETE_LOCATION", "location", req.params.id, {});
      res.json({ message: "Location deleted" });
    }),
    // ── Roles ─────────────────────────────────────────────────────────

    getRoles: asyncHandler(async (req, res) => {
      const roles = await adminRepository.getAllRoles();
      res.json({ roles });
    }),

  createRole: asyncHandler(async (req, res) => {
    const { role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids, requires_faculty } = req.body;
    if (!role_key || !display_name)
      return res.status(400).json({ message: "role_key and display_name required" });
    const role = await adminRepository.createRole(role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids, requires_faculty);
    await adminRepository.logAction(req.user.id, "CREATE_ROLE", "role", role.id, { role_key });
    res.status(201).json({ role });
  }),

  updateRole: asyncHandler(async (req, res) => {
    const { display_name, description, permissions, is_active, location_id, work_queue_type, faculty_id, department_ids, requires_faculty } = req.body;
    const role = await adminRepository.updateRole(req.params.id, display_name, description, permissions, is_active, location_id, work_queue_type, faculty_id, department_ids, requires_faculty);
    await adminRepository.logAction(req.user.id, "UPDATE_ROLE", "role", role.id, {});
    res.json({ role });
  }),
 deleteRole: asyncHandler(async (req, res) => {
    const role = await adminRepository.getRoleById(req.params.id);
    if (!role) return res.status(404).json({ message: "Role not found" });
    if (role.deleted_at) return res.status(400).json({ message: "Role is already in the trash" });

    const userCount = await adminRepository.countUsersByRole(role.role_key);
    if (userCount > 0) {
      return res.status(400).json({
        message: `Cannot delete "${role.display_name}" — ${userCount} user(s) currently have this role. Reassign or deactivate them first, or edit this role instead of deleting it.`,
      });
    }

    await adminRepository.deleteRole(req.params.id);
    await adminRepository.logAction(req.user.id, "DELETE_ROLE", "role", req.params.id, {
      role_key: role.role_key, display_name: role.display_name,
    });
    res.json({ message: "Role moved to trash" });
  }),

  getDeletedRoles: asyncHandler(async (req, res) => {
    const roles = await adminRepository.getDeletedRoles();
    res.json({ roles });
  }),

  restoreRole: asyncHandler(async (req, res) => {
    const role = await adminRepository.restoreRole(req.params.id);
    if (!role) return res.status(404).json({ message: "Role not found in trash" });
    await adminRepository.logAction(req.user.id, "RESTORE_ROLE", "role", role.id, {
      role_key: role.role_key, display_name: role.display_name,
    });
    res.json({ message: "Role restored", role });
  }),

  permanentlyDeleteRole: asyncHandler(async (req, res) => {
    const role = await adminRepository.getRoleById(req.params.id);
    if (!role) return res.status(404).json({ message: "Role not found" });
    if (!role.deleted_at) return res.status(400).json({ message: "Move the role to trash before deleting it permanently" });

    const userCount = await adminRepository.countUsersByRole(role.role_key);
    if (userCount > 0) {
      return res.status(400).json({
        message: `Cannot permanently delete "${role.display_name}" — ${userCount} user(s) currently have this role.`,
      });
    }

    const deleted = await adminRepository.permanentlyDeleteRole(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Role not found in trash" });
    await adminRepository.logAction(req.user.id, "PERMANENTLY_DELETE_ROLE", "role", req.params.id, {
      role_key: role.role_key, display_name: role.display_name,
    });
    res.json({ message: "Role permanently deleted" });
  }),

    // ── Workflow Routes ───────────────────────────────────────────────

    getWorkflows: asyncHandler(async (req, res) => {
      const workflows = await adminRepository.getAllWorkflows();
      res.json({ workflows });
    }),

    upsertWorkflow: asyncHandler(async (req, res) => {
      const { requester_id, approver_role, approver_id } = req.body;
      if (!requester_id || !approver_role)
        return res.status(400).json({ message: "requester_id and approver_role required" });
      const workflow = await adminRepository.upsertWorkflow(requester_id, approver_role, approver_id);
      await adminRepository.logAction(req.user.id, "UPSERT_WORKFLOW", "workflow", workflow.id, { requester_id, approver_role });
      res.json({ workflow });
    }),

    deleteWorkflow: asyncHandler(async (req, res) => {
      await adminRepository.deleteWorkflow(req.params.id);
      await adminRepository.logAction(req.user.id, "DELETE_WORKFLOW", "workflow", req.params.id, {});
      res.json({ message: "Workflow deleted" });
    }),

    // ── All Requests ──────────────────────────────────────────────────

    getAllRequests: asyncHandler(async (req, res) => {
      const requests = await adminRepository.getAllRequests();
      res.json({ requests });
    }),

    // ── Audit Log ─────────────────────────────────────────────────────

    getRequestDetail: asyncHandler(async (req, res) => {
      const request = await adminRepository.getRequestDetail(req.params.id);
      if (!request) return res.status(404).json({ message: "Request not found" });
      res.json({ request });
    }),

    getAuditLog: asyncHandler(async (req, res) => {
      const { source, search, action, actor, from, to } = req.query;
      const limit  = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 5000);
      const offset = Math.max(parseInt(req.query.offset) || 0, 0);
      const data = await adminRepository.getAuditLog({
        source: source === "activity" ? "activity" : "admin",
        search: search?.trim() || null,
        action: action || null,
        actorId: actor ? parseInt(actor) || null : null,
        from: /^\d{4}-\d{2}-\d{2}$/.test(from || "") ? from : null,
        to:   /^\d{4}-\d{2}-\d{2}$/.test(to || "")   ? to   : null,
        limit,
        offset,
      });
      res.json(data);
    }),

    // ── Departments ───────────────────────────────────────────────────

    addDepartment: asyncHandler(async (req, res) => {
      const { name } = req.body;
      if (!name) return res.status(400).json({ message: "Department name required" });
      const dept = await adminRepository.addDepartment(req.params.id, name);
      await adminRepository.logAction(req.user.id, "ADD_DEPARTMENT", "faculty", req.params.id, { name });
      res.status(201).json({ department: dept });
    }),

    updateDepartment: asyncHandler(async (req, res) => {
      const { name } = req.body;
      if (!name) return res.status(400).json({ message: "Department name required" });
      const dept = await adminRepository.updateDepartment(req.params.deptId, name);
      res.json({ department: dept });
    }),

    deleteDepartment: asyncHandler(async (req, res) => {
      await adminRepository.deleteDepartment(req.params.deptId);
      await adminRepository.logAction(req.user.id, "DELETE_DEPARTMENT", "faculty", req.params.id, {});
      res.json({ message: "Department deleted" });
    }),

    // ── Item Catalog ──────────────────────────────────────────────────

    getCategories: asyncHandler(async (req, res) => {
      const categories = await adminRepository.getAllCategories();
      res.json({ categories });
    }),

    createCategory: asyncHandler(async (req, res) => {
      const { name, item_type, description } = req.body;
      if (!name || !item_type)
        return res.status(400).json({ message: "name and item_type are required" });
      const category = await adminRepository.createCategory(name, item_type, description);
      await adminRepository.logAction(req.user.id, "CREATE_CATEGORY", "item_category", category.id, { name, item_type });
      res.status(201).json({ category });
    }),

    updateCategory: asyncHandler(async (req, res) => {
      const { name, item_type, description, is_active } = req.body;
      const category = await adminRepository.updateCategory(req.params.id, name, item_type, description, is_active);
      await adminRepository.logAction(req.user.id, "UPDATE_CATEGORY", "item_category", category.id, { name });
      res.json({ category });
    }),

    deleteCategory: asyncHandler(async (req, res) => {
      await adminRepository.deleteCategory(req.params.id);
      await adminRepository.logAction(req.user.id, "DELETE_CATEGORY", "item_category", req.params.id, {});
      res.json({ message: "Category deleted" });
    }),

    addCategoryItem: asyncHandler(async (req, res) => {
      const { name, description } = req.body;
      if (!name) return res.status(400).json({ message: "Item name is required" });
      const item = await adminRepository.addCategoryItem(req.params.categoryId, name, description);
      await adminRepository.logAction(req.user.id, "ADD_CATALOG_ITEM", "category_item", item.id, { name });
      res.status(201).json({ item });
    }),

    updateCategoryItem: asyncHandler(async (req, res) => {
      const { name, description, is_active } = req.body;
      const item = await adminRepository.updateCategoryItem(req.params.itemId, name, description, is_active);
      res.json({ item });
    }),

    deleteCategoryItem: asyncHandler(async (req, res) => {
      await adminRepository.deleteCategoryItem(req.params.itemId);
      await adminRepository.logAction(req.user.id, "DELETE_CATALOG_ITEM", "category_item", req.params.itemId, {});
      res.json({ message: "Item deleted" });
    }),

    // ── Item Type Approvers ───────────────────────────────────────────

    getItemTypeApprovers: asyncHandler(async (req, res) => {
      const config = await adminRepository.getAllItemTypeApprovers();
      res.json({ config });
    }),

    createItemTypeApprover: asyncHandler(async (req, res) => {
      const { item_type, approver_role, description } = req.body;
      if (!item_type || !approver_role)
        return res.status(400).json({ message: "item_type and approver_role required" });
      const row = await adminRepository.createItemTypeApprover(item_type, approver_role, description);
      await adminRepository.logAction(req.user.id, "CREATE_ITEM_TYPE_APPROVER", "item_type_approver", row.id, { item_type, approver_role });
      res.status(201).json({ row });
    }),

    updateItemTypeApprover: asyncHandler(async (req, res) => {
      const { approver_role, description, is_active } = req.body;
      const row = await adminRepository.updateItemTypeApprover(req.params.id, approver_role, description, is_active);
      await adminRepository.logAction(req.user.id, "UPDATE_ITEM_TYPE_APPROVER", "item_type_approver", row.id, { approver_role });
      res.json({ row });
    }),
    getCustomWorkflows: asyncHandler(async (req, res) => {
    const workflows = await adminRepository.getAllCustomWorkflows();
    res.json({ workflows });
  }),

  saveCustomWorkflow: asyncHandler(async (req, res) => {
    const {
      requester_id, item_type, approver_ids,
      procurement_method, min_cost, max_cost, terminal_stage, priority,
    } = req.body;
    const ALLOWED_TRACKS = ["STANDARD", "URGENT_SQ"];
    const track = ALLOWED_TRACKS.includes(procurement_method) ? procurement_method : null;

    // A requester has a single urgent path covering every item type, so an
    // urgent route stores NULL item_type. Standard routes stay per type.
    const routeItemType = track === "URGENT_SQ" ? null : item_type;

    // An urgent route may have no approval steps: the request is approved
    // as soon as it is submitted (e.g. the Vice Chancellor's own requests).
    if (!requester_id || !Array.isArray(approver_ids) || (approver_ids.length === 0 && track !== "URGENT_SQ"))
      return res.status(400).json({ message: "requester_id and approver_ids required" });
    if (track !== "URGENT_SQ" && !item_type)
      return res.status(400).json({ message: "item_type is required for a standard route" });
    if (new Set(approver_ids).size !== approver_ids.length)
      return res.status(400).json({ message: "Each approval step must use a different account" });

    const workflow = await adminRepository.saveCustomWorkflow(
      requester_id, routeItemType, approver_ids,
      {
        procurement_method: track,
        min_cost: min_cost === undefined || min_cost === null || min_cost === '' ? null : Number(min_cost),
        max_cost: max_cost === undefined || max_cost === null || max_cost === '' ? null : Number(max_cost),
        terminal_stage: terminal_stage || 'SUPPLY_BRANCH',
        priority: Number(priority) || 0,
      }
    );
    await adminRepository.logAction(req.user.id, "SAVE_CUSTOM_WORKFLOW", "custom_workflow", workflow.id, { requester_id, item_type });
    res.status(201).json({ workflow });
  }),

  deleteCustomWorkflow: asyncHandler(async (req, res) => {
    await adminRepository.deleteCustomWorkflow(req.params.id);
    await adminRepository.logAction(req.user.id, "DELETE_CUSTOM_WORKFLOW", "custom_workflow", req.params.id, {});
    res.json({ message: "Workflow deleted" });
  }),
  getItemTypes: asyncHandler(async (req, res) => {
    const types = await adminRepository.getAllItemTypes();
    res.json({ types });
  }),

  createItemType: asyncHandler(async (req, res) => {
    const { type_key, display_name } = req.body;
    if (!type_key || !display_name)
      return res.status(400).json({ message: "type_key and display_name required" });
    const type = await adminRepository.createItemType(type_key, display_name);
    await adminRepository.logAction(req.user.id, "CREATE_ITEM_TYPE", "item_type", type.id, { type_key });
    res.status(201).json({ type });
  }),

  updateItemType: asyncHandler(async (req, res) => {
    const { display_name, is_active } = req.body;
    const type = await adminRepository.updateItemType(req.params.id, display_name, is_active);
    res.json({ type });
  }),

  deleteItemType: asyncHandler(async (req, res) => {
    const type = await adminRepository.getItemTypeById(req.params.id);
    if (!type) return res.status(404).json({ message: "Item type not found" });
    const u = await adminRepository.getItemTypeUsage(type.type_key);
    const uses = [
      u.categories    && `${u.categories} categor${u.categories === 1 ? "y" : "ies"}`,
      (u.requests || u.request_items) && "purchase requests",
      u.workflows     && `${u.workflows} workflow route${u.workflows === 1 ? "" : "s"}`,
      u.approvers     && "item type approvers",
    ].filter(Boolean);
    if (uses.length > 0) {
      throw new ApiError(400, `"${type.display_name}" is used by ${uses.join(", ")}. Delete or move those first, or deactivate this type instead.`);
    }
    await adminRepository.deleteItemType(type.id);
    await adminRepository.logAction(req.user.id, "DELETE_ITEM_TYPE", "item_type", type.id, { type_key: type.type_key });
    res.json({ message: "Item type deleted" });
  }),

    // ── Request Number Configs ─────────────────────────────────────────

    getRequestNumberConfigs: asyncHandler(async (req, res) => {
      const configs = await adminRepository.getRequestNumberConfigs();
      res.json({ configs });
    }),

    // Used by the "Add/Edit Workflow Route" modal to know which series
    // already exist for a given requester, so the admin can reuse one
    // for a new item type instead of being blocked or silently forced
    // to reuse the wrong one.
    getRequestNumberConfigsByRequester: asyncHandler(async (req, res) => {
      const configs = await adminRepository.getRequestNumberConfigsByRequester(req.params.requesterId);
      res.json({ configs });
    }),

    saveRequestNumberConfig: asyncHandler(async (req, res) => {
      const { starting_number, requester_id, item_type, reuse_config_id } = req.body;

      let config;

      if (requester_id) {
        if (!item_type) {
          return res.status(400).json({ message: "item_type is required for a per-requester series" });
        }

        if (reuse_config_id) {
          // Reuse an existing series (from another item type) for this item type
          const existing = await adminRepository.getRequestNumberConfigsByRequester(requester_id);
          const source = existing.find((c) => String(c.id) === String(reuse_config_id));
          if (!source) return res.status(400).json({ message: "Selected series not found" });

          config = await adminRepository.upsertRequestNumberConfigForRequester(
            requester_id,
            item_type,
            source.faculty_code,
            source.start_serial
          );
        } else {
          // Create a brand new series for this requester + item type
          if (!starting_number) return res.status(400).json({ message: "starting_number is required" });

          const parts = starting_number.trim().toUpperCase().split("-");
          const start_serial = parseInt(parts[parts.length - 1], 10);
          if (isNaN(start_serial) || start_serial < 1) {
            return res.status(400).json({ message: "Starting number must end in a valid number, e.g. 001" });
          }

          const prefix = parts.slice(0, parts.length - 1).join("-");
          if (!prefix) return res.status(400).json({ message: "Enter a prefix before the number, e.g. VC-001" });

          config = await adminRepository.upsertRequestNumberConfigForRequester(
            requester_id,
            item_type,
            prefix,
            start_serial
          );
        }
      } else {
        // Faculty/department-wide series (no specific requester override)
        if (!starting_number) return res.status(400).json({ message: "starting_number is required" });

        const parts = starting_number.trim().toUpperCase().split("-");
        const start_serial = parseInt(parts[parts.length - 1], 10);
        if (isNaN(start_serial) || start_serial < 1) {
          return res.status(400).json({ message: "Starting number must end in a valid number, e.g. 001" });
        }
        if (parts.length < 3) {
          return res.status(400).json({ message: "Format must be FACULTY-DEPT-001" });
        }
        const faculty_code = parts[0];
        const department_code = parts.slice(1, parts.length - 1).join("-");
        config = await adminRepository.upsertRequestNumberConfig(faculty_code, department_code, start_serial);
      }

      await adminRepository.logAction(req.user.id, "SAVE_REQUEST_NUMBER_CONFIG", "request_number_config", config.id, {
        requester_id,
        item_type,
        starting_number,
        reuse_config_id: reuse_config_id || null,
      });
      res.status(201).json({ config });
    }),

    deleteRequestNumberConfig: asyncHandler(async (req, res) => {
      await adminRepository.deleteRequestNumberConfig(req.params.id);
      await adminRepository.logAction(req.user.id, "DELETE_REQUEST_NUMBER_CONFIG", "request_number_config", req.params.id, {});
      res.json({ message: "Config deleted" });
    }),
  
  // ── System settings ───────────────────────────────────────────────
  getSettings: asyncHandler(async (req, res) => {
    const settings = await adminRepository.getAllSettings();
    res.json({ settings });
  }),

  updateSetting: asyncHandler(async (req, res) => {
    const { key } = req.params;
    const { value } = req.body;

    if (value === undefined || value === null) {
      throw new ApiError(400, "A value is required");
    }

    const updated = await adminRepository.updateSetting(key, value, req.user?.id);
    res.json({ setting: updated });
  }),
};