import { authService } from "../services/authService.js";
import { userRepository } from "../repositories/userRepository.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";

export const authController = {
  register: asyncHandler(async (req, res) => {
    const data = await authService.register(req.body);
    res.status(201).json(data);
  }),

  login: asyncHandler(async (req, res) => {
    const data = await authService.login(req.body.email, req.body.password);
    res.json(data);
  }),

  me: asyncHandler(async (req, res) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    const me = await userRepository.findById(req.user.id);
    let permissions = [];
    let work_queue_type = null;
    try {
      const roles = await adminRepository.getAllRoles();
      const found = roles.find((r) => r.role_key === me.role && r.is_active);
      permissions = Array.isArray(found?.permissions)
        ? found.permissions.map((p) => p.toUpperCase())
        : [];
      work_queue_type = found?.work_queue_type || null;
    } catch {}
    res.json({ ...me, permissions, work_queue_type });
  }),

  usersByRole: asyncHandler(async (req, res) => {
    const role = req.query.role;
    if (!role || typeof role !== "string") {
      return res.status(400).json({ message: "Query param 'role' is required" });
    }
    const users = await userRepository.findByRole(role);
    res.json(users);
  }),

  usersByRoleName: asyncHandler(async (req, res) => {
    const users = await userRepository.findByRole(req.params.role);
    res.json(users);
  }),

  tecEligibleUsers: asyncHandler(async (req, res) => {
    const users = await userRepository.findByPermissions(["TEC_BOARD_ACCESS"]);
    res.json(users);
  }),

  committeeEligibleUsers: asyncHandler(async (req, res) => {
    const { type } = req.query;
    const all = await committeeReportRepository.listActiveCommitteeUsers();
    const typeOf = (u) => {
      const memberType = String(u.member_type || "").toUpperCase();
      if (memberType.includes("MAJOR")) return "MAJOR_COMMITTEE";
      if (memberType.includes("MINOR")) return "MINOR_COMMITTEE";
      return `${u.role || ""} ${u.role_label || ""}`.toUpperCase().includes("MAJOR") ? "MAJOR_COMMITTEE" : "MINOR_COMMITTEE";
    };
    const users = all
      .filter((u) => !type || typeOf(u) === type)
      .map((u) => ({ id: u.user_id, full_name: u.full_name, email: u.email, role: u.role }));
    res.json(users);
  }),
   myPermissions: asyncHandler(async (req, res) => {
  try {
    const roles = await adminRepository.getAllRoles();
    const found = roles.find(
      (r) => r.role_key === req.user.role && r.is_active
    );
    const permissions = Array.isArray(found?.permissions)
      ? found.permissions.map((p) => p.toUpperCase())
      : [];

    const me = await userRepository.findById(req.user.id);
    let departments = [];
    if (me?.faculty) {
      const faculties = await adminRepository.getAllFaculties();
      const facultyRow = faculties.find((f) => f.name === me.faculty);
      departments = (facultyRow?.departments || []).map((d) => d.name);
    }

    const monitorScope = {
      facultyName: me?.faculty || null,
      departments,
    };
    res.json({ permissions, monitorScope });
  } catch {
    res.json({ permissions: [], monitorScope: { facultyName: null, departments: [] } });
  }
}),

changePassword: asyncHandler(async (req, res) => {
    const data = await authService.changePassword(
      req.user.id,
      req.body.currentPassword,
      req.body.newPassword,
    );
    res.json(data);
  }),

  forgotPassword: asyncHandler(async (req, res) => {
    const data = await authService.requestPasswordReset(req.body.email, req.body.note);
    res.json(data);
  }),

registerAssistant: asyncHandler(async (req, res) => {
    const data = await authService.registerManageAssistant(req.user, req.body);
    res.status(201).json(data);
  }),

  listManageAssistants: asyncHandler(async (req, res) => {
    const list = await authService.listManageAssistants(req.user);
    res.json(list);
  }),

  setManageAssistantStatus: asyncHandler(async (req, res) => {
    const data = await authService.setManageAssistantActive(req.user, Number(req.params.id), !!req.body.isActive);
    res.json(data);
  }),

  deleteManageAssistant: asyncHandler(async (req, res) => {
    const data = await authService.deleteManageAssistant(req.user, Number(req.params.id));
    res.json(data);
  }),
};