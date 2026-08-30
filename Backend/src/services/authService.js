import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";


const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");

const findManageAssistantRole = async () => {
  const roles = await adminRepository.getAllRoles();
  return roles.find(
    (r) => r.is_active && (r.permissions || []).map((p) => p.toUpperCase()).includes("MANAGE_ASSISTANT")
  );
};
const signToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role, faculty: user.faculty },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
  const findRoleByPermission = async (permKey) => {
  const roles = await adminRepository.getAllRoles();
  return roles.find(
    (r) => r.is_active && (r.permissions || []).map((p) => p.toUpperCase()).includes(permKey)
  );
};

// Fetch permissions array for a role from system_roles table
const getRoleRecord = async (role) => {
  try {
    const roles = await adminRepository.getAllRoles();
    return roles.find((r) => r.role_key === role && r.is_active) || null;
  } catch {
    return null;
  }
};

export const authService = {
  async register(payload) {
    const existing = await userRepository.findByEmail(payload.email);
    if (existing) throw new ApiError(409, "Email already exists");

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const user = await userRepository.create({
      fullName: payload.fullName,
      email: payload.email,
      passwordHash,
      role: payload.role,
      faculty: payload.faculty,
      department: payload.department,
    });

    return { message: "Registration successful. Please wait for admin approval." };
  },
async registerManageAssistant(currentUser, payload) {
    if (!isSupplyBranch(currentUser)) {
      throw new ApiError(403, "Only supply branch can register manage assistants");
    }
    const role = await findManageAssistantRole();
    if (!role) {
      throw new ApiError(400, "No 'Manage Assistant' role configured. Ask admin to enable it in Roles & Permissions.");
    }
    const existing = await userRepository.findByEmail(payload.email);
    if (existing) throw new ApiError(409, "Email already exists");

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const user = await userRepository.create({
      fullName: payload.fullName,
      email: payload.email,
      passwordHash,
      role: role.role_key,
      faculty: null,
      department: null,
    });
    return { message: "Manage assistant registered. Waiting for admin approval.", user };
  },

  async listManageAssistants(currentUser) {
    if (!isSupplyBranch(currentUser)) {
      throw new ApiError(403, "Only supply branch can view manage assistants");
    }
    return userRepository.findByPermission("MANAGE_ASSISTANT", null);
  },
  async login(email, password) {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new ApiError(401, "Invalid credentials");

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new ApiError(401, "Invalid credentials");

    if (user.status === "pending")
      throw new ApiError(403, "Your account is pending admin approval");
    if (user.status === "inactive" || user.status === "rejected")
      throw new ApiError(403, "Your account has been deactivated");

    // ── Fetch permissions for this role ──────────────────────────────
    // ── Fetch role record (permissions + work_queue_type) ─────────────
    const roleRecord = await getRoleRecord(user.role);
    const permissions = Array.isArray(roleRecord?.permissions) ? roleRecord.permissions : [];

    const safeUser = {
      id:          user.id,
      name:        user.full_name,
      email:       user.email,
      role:        user.role,
      faculty:     user.faculty,
      department:  user.department,
      created_at:  user.created_at,
      permissions,
      work_queue_type: roleRecord?.work_queue_type || null,
    };

    return { user: safeUser, token: signToken(safeUser) };
  },
  async registerTecOrCommitteeMember(currentUser, payload) {
  if (!isSupplyBranch(currentUser)) {
    throw new ApiError(403, "Only supply branch can register this member");
  }
  const permKey = payload.memberType === "TEC_BOARD" ? "TEC_BOARD_ACCESS" : "COMMITTEE_ACCESS";
  const role = await findRoleByPermission(permKey);
  if (!role) {
    throw new ApiError(400, `No role configured with ${permKey}. Ask admin to enable it in Roles & Permissions.`);
  }
  const existing = await userRepository.findByEmail(payload.email);
  if (existing) throw new ApiError(409, "Email already exists");

  const passwordHash = await bcrypt.hash(payload.password, 10);
  const user = await userRepository.create({
    fullName: payload.fullName,
    email: payload.email,
    passwordHash,
    role: role.role_key,
    faculty: null,
    department: null,
  });
  return user;
},
};