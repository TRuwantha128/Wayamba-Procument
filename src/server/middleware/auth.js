import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    
    console.log("🔐 Auth Middleware:", {
      method: req.method,
      url: req.path,
      hasAuthHeader: !!authHeader,
      headerPreview: authHeader ? authHeader.substring(0, 30) + "..." : "NONE",
    });

    // Extract token from Bearer 
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!token) {
      console.warn("⚠️  No token provided in Authorization header");
      return res.status(401).json({ message: "Missing bearer token" });
    }

    console.log("🔑 Token extracted, verifying with JWT secret...");

    // Verify token
    const payload = jwt.verify(token, env.jwtSecret);
    
    console.log("✅ Token verified successfully:", {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    });

    // Attach user info to request object
   // Attach user info to request object
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      is_admin: payload.is_admin || false,
    };

    let dbUser = null;
    try {
      const { userRepository } = await import("../repositories/userRepository.js");
      dbUser = await userRepository.findById(payload.sub);
    } catch {
      return res.status(503).json({ message: "Service temporarily unavailable. Please try again." });
    }

    if (!dbUser) {
      return res.status(401).json({ message: "Account not found. Please sign in again." });
    }
    if (dbUser.status === "deleted") {
      return res.status(401).json({ message: "This account has been deleted." });
    }
    if (dbUser.status !== "active") {
      return res.status(401).json({ message: "Your account is not active. Please contact the administrator." });
    }

    req.user.role = dbUser.role;
    req.user.email = dbUser.email;
    req.user.is_admin = payload.is_admin === true && dbUser.is_admin === true;
    req.user.faculty = dbUser.faculty || null;
    req.user.department = dbUser.department || null;

    if (dbUser?.password_changed_at && payload.iat) {
      const changedAt = Math.floor(new Date(dbUser.password_changed_at).getTime() / 1000);
      if (payload.iat < changedAt) {
        return res.status(401).json({ message: "Your password was changed. Please sign in again." });
      }
    }

    if (dbUser?.must_change_password && !req.user.is_admin) {
      const path = (req.originalUrl || "").split("?")[0];
      const allowed = ["/api/auth/change-password", "/api/auth/me"];
      if (!allowed.includes(path)) {
        return res.status(403).json({
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "You must change your password before continuing.",
        });
      }
    }

    try {
      const { adminRepository } = await import("../repositories/adminRepository.js");
      const roles = await adminRepository.getAllRoles();
      const found = roles.find(r => r.role_key === req.user.role && r.is_active);
      req.user.permissions = Array.isArray(found?.permissions) ? found.permissions.map(p => p.toUpperCase()) : [];
    } catch {
      req.user.permissions = [];
    }

    console.log("✅ User attached to request:", req.user);
    return next();
  } catch (error) {
    console.error("❌ Authentication failed:", {
      errorName: error.name,
      errorMessage: error.message,
      url: req.path,
    });

    if (error.name === "TokenExpiredError") {
      console.warn("⚠️  Token expired");
      return res.status(401).json({ message: "Token expired" });
    }

    if (error.name === "JsonWebTokenError") {
      console.warn("⚠️  Invalid token format");
      return res.status(401).json({ message: "Invalid token" });
    }

    return res.status(401).json({ message: "Authentication failed" });
  }
};

export const requirePermission =
  (...permissions) =>
  (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: "Unauthorized" });
    const mine = (req.user.permissions || []).map((p) => String(p).toUpperCase());
    if (req.user.is_admin || permissions.some((p) => mine.includes(String(p).toUpperCase()))) return next();
    return res.status(403).json({ message: "You do not have permission to open this page" });
  };

export const authorize =
  (...roles) =>
  (req, res, next) => {
    console.log("🛡️  Authorization check:", {
      userRole: req.user?.role,
      allowedRoles: roles,
      hasUser: !!req.user,
    });

    if (!req.user) {
      console.error("❌ No user attached to request");
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!roles.includes(req.user.role)) {
      console.error("❌ User role not authorized:", {
        userRole: req.user.role,
        allowedRoles: roles,
      });
      return res.status(403).json({ 
        message: `Forbidden. Required roles: ${roles.join(", ")}` 
      });
    }

    console.log("✅ Authorization successful for role:", req.user.role);
    return next();
  };