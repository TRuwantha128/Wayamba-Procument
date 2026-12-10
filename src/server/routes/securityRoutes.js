import { Router } from "../http/router.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authenticate } from "../middleware/auth.js";
import { authenticateSecurity } from "../middleware/securityAuth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { securityGateService as service } from "../services/securityGateService.js";

const router = Router();

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const usernameKey = (req) => String(req.body?.username || "").trim().toLowerCase();
const signInMessage = "Too many failed sign-in attempts. Please wait 15 minutes and try again.";
const loginLimits = [
  rateLimit({ name: "security-login-ip-user", windowMs: FIFTEEN_MINUTES, max: 5, key: usernameKey, countWhen: (s) => s === 401, message: signInMessage }),
  rateLimit({ name: "security-login-user", windowMs: FIFTEEN_MINUTES, max: 20, key: usernameKey, byIp: false, countWhen: (s) => s === 401, message: signInMessage }),
];
// Typed pass numbers and codes that do not match.
const checkLimit = rateLimit({
  name: "security-check",
  windowMs: FIFTEEN_MINUTES,
  max: 20,
  key: (req) => String(req.security?.account?.id || ""),
  byIp: false,
  countWhen: (s) => s === 404,
  message: "Too many wrong pass numbers or codes. Wait 15 minutes, or call the supply branch.",
});

// ── Gate app ───────────────────────────────────────────────────────────────
router.post("/login", ...loginLimits, asyncHandler(async (req, res) => {
  res.json(await service.login(req.body, { ip: req.ip, device: req.get("user-agent") }));
}));
router.get("/me", authenticateSecurity, (req, res) => {
  res.json(service.me(req.security));
});
router.post("/logout", authenticateSecurity, asyncHandler(async (req, res) => {
  res.json(await service.logout(req.security));
}));
router.post("/check", authenticateSecurity, checkLimit, asyncHandler(async (req, res) => {
  res.json(await service.check(req.security, req.body));
}));
router.post("/passes/:id/vehicles/:vehicleId/enter", authenticateSecurity, asyncHandler(async (req, res) => {
  res.json(await service.enter(req.security, Number(req.params.id), Number(req.params.vehicleId)));
}));
router.post("/passes/:id/vehicles/:vehicleId/exit", authenticateSecurity, asyncHandler(async (req, res) => {
  res.json(await service.exit(req.security, Number(req.params.id), Number(req.params.vehicleId)));
}));
router.get("/history", authenticateSecurity, asyncHandler(async (req, res) => {
  res.json(await service.history(req.security));
}));

// ── Supply branch ──────────────────────────────────────────────────────────
const staff = Router();
staff.use(authenticate);
staff.get("/accounts", asyncHandler(async (req, res) => {
  res.json(await service.list(req.user));
}));
staff.post("/accounts", asyncHandler(async (req, res) => {
  res.status(201).json(await service.create(req.user, req.body));
}));
staff.put("/accounts/:id", asyncHandler(async (req, res) => {
  res.json(await service.rename(req.user, Number(req.params.id), req.body));
}));
staff.post("/accounts/:id/reset-password", asyncHandler(async (req, res) => {
  res.json(await service.resetPassword(req.user, Number(req.params.id)));
}));
staff.post("/accounts/:id/disable", asyncHandler(async (req, res) => {
  res.json(await service.setActive(req.user, Number(req.params.id), false));
}));
staff.post("/accounts/:id/enable", asyncHandler(async (req, res) => {
  res.json(await service.setActive(req.user, Number(req.params.id), true));
}));
staff.get("/activity", asyncHandler(async (req, res) => {
  res.json(await service.activity(req.user, req.query.account_id ? Number(req.query.account_id) : null));
}));
router.use("/manage", staff);

export default router;
