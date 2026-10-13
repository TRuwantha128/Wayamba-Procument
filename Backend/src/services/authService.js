import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";
import { validatePassword } from "../utils/passwordPolicy.js";


const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");

const findManageAssistantRole = async () => {
  const roles = await adminRepository.getAllRoles();
  return roles.find((r) => {
    const perms = (r.permissions || []).map((p) => p.toUpperCase());
    const isSupplyBranchRole = ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"].some((p) => perms.includes(p));
    return r.is_active && perms.includes("MANAGE_ASSISTANT") && !isSupplyBranchRole;
  });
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
    const list = await userRepository.findByPermission("MANAGE_ASSISTANT", null);
    return list.filter((u) => u.status !== "deleted");
  },

  async setManageAssistantActive(currentUser, userId, isActive) {
    if (!isSupplyBranch(currentUser)) {
      throw new ApiError(403, "Only supply branch can change manage assistant status");
    }
    if (Number(userId) === Number(currentUser.id)) {
      throw new ApiError(400, "You cannot change your own account");
    }
    const list = await userRepository.findByPermission("MANAGE_ASSISTANT", null);
    const target = list.find((u) => Number(u.id) === Number(userId) && u.status !== "deleted");
    if (!target) throw new ApiError(404, "Manage assistant not found");
    if (target.status === "pending") {
      throw new ApiError(400, "This account is still waiting for administrator approval");
    }
    if (target.status === "rejected") {
      throw new ApiError(400, "This account was rejected by the administrator");
    }
    const updated = await userRepository.setStatus(target.id, isActive ? "active" : "inactive");
    try {
      await adminRepository.logAction(currentUser.id, isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED", "user", target.id, { email: target.email });
    } catch {}
    return { id: target.id, status: updated.status };
  },

  async deleteManageAssistant(currentUser, userId) {
    if (!isSupplyBranch(currentUser)) {
      throw new ApiError(403, "Only supply branch can delete manage assistants");
    }
    if (Number(userId) === Number(currentUser.id)) {
      throw new ApiError(400, "You cannot delete your own account");
    }
    const list = await userRepository.findByPermission("MANAGE_ASSISTANT", null);
    const target = list.find((u) => Number(u.id) === Number(userId) && u.status !== "deleted");
    if (!target) throw new ApiError(404, "Manage assistant not found");
    await userRepository.softDelete(target.id);
    try {
      await adminRepository.logAction(currentUser.id, "ACCOUNT_DELETED", "user", target.id, { email: target.email });
    } catch {}
    return { id: target.id, deleted: true };
  },
  async login(email, password) {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new ApiError(401, "Invalid credentials");

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new ApiError(401, "Invalid credentials");

    if (user.status === "pending")
      throw new ApiError(403, "Your account is pending admin approval");
    if (user.status === "inactive" || user.status === "rejected" || user.status === "deleted")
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
      must_change_password: !!user.must_change_password,
    };

    return { user: safeUser, token: signToken(safeUser) };
  },

  async changePassword(userId, currentPassword, newPassword) {
    const user = await userRepository.findByIdWithPassword(userId);
    if (!user) throw new ApiError(404, "User not found");

    if (!currentPassword) throw new ApiError(400, "Current password is required.");
    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) throw new ApiError(400, "Current password is incorrect.");

    const problem = validatePassword(newPassword);
    if (problem) throw new ApiError(400, problem);

    const sameAsOld = await bcrypt.compare(newPassword, user.password_hash);
    if (sameAsOld) throw new ApiError(400, "New password must be different from your current password.");

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await userRepository.updatePassword(userId, passwordHash, false);

    try {
      await adminRepository.logAction(userId, "PASSWORD_CHANGED", "user", userId, {
        email: updated.email,
        after_reset: !!user.must_change_password,
      });
    } catch {}

    const safeUser = {
      id: updated.id,
      name: updated.full_name,
      email: updated.email,
      role: updated.role,
      faculty: updated.faculty,
    };

    return {
      message: "Password changed successfully.",
      token: signToken(safeUser),
      must_change_password: false,
    };
  },

  async requestPasswordReset(email, note) {
    const genericReply = {
      message: "If this email belongs to an account, the administrator has been notified and will contact you with a temporary password.",
    };
    if (!email || typeof email !== "string") throw new ApiError(400, "Email is required.");

    const user = await userRepository.findByEmail(email.trim());
    if (!user || user.is_admin) return genericReply;

    const cleanNote = typeof note === "string" ? note.trim().slice(0, 300) : "";
    await userRepository.createPasswordResetRequest(user.id, cleanNote || null);
    return genericReply;
  },
  async registerTecOrCommitteeMember(currentUser, payload) {
  if (!isSupplyBranch(currentUser)) {
    throw new ApiError(403, "Only supply branch can register this member");
  }
  const permKey = payload.memberType === "TEC_BOARD" ? "TEC_BOARD_ACCESS" : "COMMITTEE_ACCESS";
  let role = null;
  if (payload.roleKey) {
    const roles = await adminRepository.getAllRoles();
    role = roles.find((r) => r.role_key === payload.roleKey && r.is_active) || null;
    if (!role) throw new ApiError(400, "That role is not available");
    const perms = Array.isArray(role.permissions) ? role.permissions : JSON.parse(role.permissions || "[]");
    if (!perms.map((p) => String(p).toUpperCase()).includes(permKey)) {
      throw new ApiError(400, `The role ${role.display_name} does not have ${permKey}`);
    }
  } else {
    role = await findRoleByPermission(permKey);
  }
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