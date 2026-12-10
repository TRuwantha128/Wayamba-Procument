import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { securityRepository } from "../repositories/securityRepository.js";

// Gate app tokens use their own key, so they never open staff or supplier routes.
const SECURITY_KEY = crypto.createHash("sha256").update(`security-gate:${env.jwtSecret}`).digest("hex");
const SECURITY_TOKEN_TTL = process.env.SECURITY_JWT_EXPIRES_IN || "16h";

export const signSecurityToken = (account, session) =>
  jwt.sign(
    { sub: String(account.id), s: String(session.id), v: account.token_version, typ: "security" },
    SECURITY_KEY,
    { expiresIn: SECURITY_TOKEN_TTL },
  );

const ended = { message: "Your duty session has ended. Please sign in again.", code: "SESSION_ENDED" };

export const authenticateSecurity = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please sign in." });

  let payload;
  try {
    payload = jwt.verify(token, SECURITY_KEY);
  } catch {
    return res.status(401).json(ended);
  }
  if (payload.typ !== "security") return res.status(401).json({ message: "Please sign in." });

  try {
    const account = await securityRepository.findById(payload.sub);
    if (!account || Number(account.token_version) !== Number(payload.v)) return res.status(401).json(ended);
    if (!account.is_active) return res.status(401).json({ message: "This gate login is turned off. Please contact the supply branch." });
    const session = await securityRepository.findSession(payload.s);
    if (!session || session.ended_at || String(session.account_id) !== String(account.id)) return res.status(401).json(ended);
    securityRepository.touchSession(session.id).catch(() => {});
    req.security = { account, session };
    return next();
  } catch {
    return res.status(503).json({ message: "Service temporarily unavailable. Please try again." });
  }
};
