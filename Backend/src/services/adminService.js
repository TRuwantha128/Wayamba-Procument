import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { ApiError } from "../utils/apiError.js";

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

  async activateAccount(adminId, userId) {
    const user = await adminRepository.updateUserStatus(userId, "active");
    if (!user) throw new ApiError(404, "User not found");
    await adminRepository.logAction(adminId, "ACTIVATE_ACCOUNT", "user", userId, {});
    return user;
  },
};
