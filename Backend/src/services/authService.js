import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";

const signToken = (user) =>
  jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );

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

  async login(email, password) {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new ApiError(401, "Invalid credentials");

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new ApiError(401, "Invalid credentials");

    if (user.status === "pending") {
      throw new ApiError(403, "Your account is pending admin approval");
    }
    if (user.status === "inactive" || user.status === "rejected") {
      throw new ApiError(403, "Your account has been deactivated");
    }

    const safeUser = {
      id: user.id,
      name: user.full_name,
      email: user.email,
      role: user.role,
      faculty: user.faculty,
      department: user.department,
      created_at: user.created_at,
    };

    return { user: safeUser, token: signToken(safeUser) };
  },
};