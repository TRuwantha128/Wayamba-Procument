import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { supplierAccountRepository } from "../repositories/supplierAccountRepository.js";

// Supplier portal tokens are signed with a different key from staff tokens,
// so a supplier token can never open a staff route (and the other way round).
const SUPPLIER_KEY = crypto.createHash("sha256").update(`supplier-portal:${env.jwtSecret}`).digest("hex");
const SUPPLIER_TOKEN_TTL = process.env.SUPPLIER_JWT_EXPIRES_IN || "12h";

export const signSupplierToken = (account) =>
  jwt.sign(
    { sub: String(account.id), sid: account.supplier_id ? String(account.supplier_id) : null, v: account.token_version, typ: "supplier" },
    SUPPLIER_KEY,
    { expiresIn: SUPPLIER_TOKEN_TTL },
  );

export const authenticateSupplier = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please sign in." });

  let payload;
  try {
    payload = jwt.verify(token, SUPPLIER_KEY);
  } catch {
    return res.status(401).json({ message: "Your session has ended. Please sign in again." });
  }
  if (payload.typ !== "supplier") return res.status(401).json({ message: "Please sign in." });

  try {
    const account = await supplierAccountRepository.findById(payload.sub);
    if (!account || Number(account.token_version) !== Number(payload.v)) {
      return res.status(401).json({ message: "Your session has ended. Please sign in again." });
    }
    if (account.status !== "active") {
      return res.status(401).json({ message: "This supplier account is not active. Please contact the supply branch." });
    }
    if (account.supplier_active === false) {
      return res.status(401).json({ message: "This supplier is deactivated. Please contact the supply branch." });
    }
    if (account.must_change_password) {
      const path = (req.originalUrl || "").split("?")[0];
      if (!["/api/supplier-portal/me", "/api/supplier-portal/change-password"].includes(path)) {
        return res.status(403).json({ code: "PASSWORD_CHANGE_REQUIRED", message: "Please choose your own password first." });
      }
    }
    req.supplierAccount = account;
    return next();
  } catch {
    return res.status(503).json({ message: "Service temporarily unavailable. Please try again." });
  }
};
