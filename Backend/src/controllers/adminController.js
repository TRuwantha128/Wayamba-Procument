import { adminService } from "../services/adminService.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { asyncHandler } from "../utils/asyncHandler.js";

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
  const faculty = await adminRepository.updateFaculty(
    req.params.id, name, location, is_active, departments
  );
  await adminRepository.logAction(req.user.id, "UPDATE_FACULTY", "faculty", faculty.id, { name });
  res.json({ faculty });
}),

  // ── Roles ─────────────────────────────────────────────────────────

  getRoles: asyncHandler(async (req, res) => {
    const roles = await adminRepository.getAllRoles();
    res.json({ roles });
  }),

  createRole: asyncHandler(async (req, res) => {
    const { role_key, display_name, description, permissions } = req.body;
    if (!role_key || !display_name)
      return res.status(400).json({ message: "role_key and display_name required" });
    const role = await adminRepository.createRole(role_key, display_name, description, permissions);
    await adminRepository.logAction(req.user.id, "CREATE_ROLE", "role", role.id, { role_key });
    res.status(201).json({ role });
  }),

  updateRole: asyncHandler(async (req, res) => {
    const { display_name, description, permissions, is_active } = req.body;
    const role = await adminRepository.updateRole(
      req.params.id, display_name, description, permissions, is_active
    );
    await adminRepository.logAction(req.user.id, "UPDATE_ROLE", "role", role.id, {});
    res.json({ role });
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

  getAuditLog: asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 100;
    const log = await adminRepository.getAuditLog(limit);
    res.json({ log });
  }),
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
};
