import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";
import { userRepository } from "../repositories/userRepository.js";
import { generateTemporaryPassword } from "../utils/passwordPolicy.js";

const signAdminToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role, is_admin: true },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

export const adminService = {
  async login(email, password) {
    const user = await adminRepository.findByEmailForAdmin(email);
    if (!user) throw new ApiError(401, "Invalid admin credentials");

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new ApiError(401, "Invalid admin credentials");

    const safeUser = {
      id: user.id,
      name: user.full_name,
      email: user.email,
      role: user.role,
      is_admin: true,
    };

    await adminRepository.logAction(user.id, "ADMIN_LOGIN", "user", user.id, {});

    return { user: safeUser, token: signAdminToken(safeUser) };
  },

  async approveAccount(adminId, userId) {
    const user = await adminRepository.updateUserStatus(userId, "active");
    if (!user) throw new ApiError(404, "User not found");
    await adminRepository.logAction(adminId, "APPROVE_ACCOUNT", "user", userId, { email: user.email });
    return user;
  },

  async rejectAccount(adminId, userId) {
    const user = await adminRepository.updateUserStatus(userId, "rejected");
    if (!user) throw new ApiError(404, "User not found");
    await adminRepository.logAction(adminId, "REJECT_ACCOUNT", "user", userId, { email: user.email });
    return user;
  },

  async deactivateAccount(adminId, userId) {
    const user = await adminRepository.updateUserStatus(userId, "inactive");
    if (!user) throw new ApiError(404, "User not found");
    await adminRepository.logAction(adminId, "DEACTIVATE_ACCOUNT", "user", userId, {});
    return user;
  },

  async resetPassword(adminId, userId) {
    const target = await adminRepository.findUserById(userId);
    if (!target) throw new ApiError(404, "User not found");
    if (target.is_admin) throw new ApiError(400, "Administrator passwords cannot be reset from here");

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    await userRepository.updatePassword(target.id, passwordHash, true);
    await adminRepository.resolvePasswordResetRequests(target.id, adminId);
    await adminRepository.logAction(adminId, "RESET_PASSWORD", "user", target.id, { email: target.email });

    return {
      user: { id: target.id, full_name: target.full_name, email: target.email },
      temporaryPassword,
    };
  },

  async dismissPasswordRequest(adminId, requestId) {
    const row = await adminRepository.dismissPasswordResetRequest(requestId, adminId);
    if (!row) throw new ApiError(404, "Request not found");
    await adminRepository.logAction(adminId, "DISMISS_PASSWORD_REQUEST", "user", row.user_id, {});
    return row;
  },

  async activateAccount(adminId, userId) {
    const user = await adminRepository.updateUserStatus(userId, "active");
    if (!user) throw new ApiError(404, "User not found");
    await adminRepository.logAction(adminId, "ACTIVATE_ACCOUNT", "user", userId, {});
    return user;
  },
};
