import { authService } from "../services/authService.js";
import { userRepository } from "../repositories/userRepository.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { adminRepository } from "../repositories/adminRepository.js";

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
    const users = await userRepository.findByRole("TEC_BOARD_MEMBER");
    res.json(users);
  }),

  committeeEligibleUsers: asyncHandler(async (req, res) => {
    const { type } = req.query;
    let users = [];
    if (type === "MINOR_COMMITTEE") {
      users = await userRepository.findByRole("MINOR_COMMITTEE_MEMBER");
    } else if (type === "MAJOR_COMMITTEE") {
      users = await userRepository.findByRole("MAJOR_COMMITTEE_MEMBER");
    } else {
      const [minor, major] = await Promise.all([
        userRepository.findByRole("MINOR_COMMITTEE_MEMBER"),
        userRepository.findByRole("MAJOR_COMMITTEE_MEMBER"),
      ]);
      users = [...minor, ...major];
    }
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

  deleteManageAssistant: asyncHandler(async (req, res) => {
    const data = await authService.deleteManageAssistant(req.user, Number(req.params.id));
    res.json(data);
  }),
};