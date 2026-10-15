import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authenticate } from "../middleware/auth.js";
import { authenticateSupplier } from "../middleware/supplierAuth.js";
import { rateLimit, emailKey } from "../middleware/rateLimit.js";
import { supplierPortalService as service } from "../services/supplierPortalService.js";

const router = Router();

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const signInMessage = "Too many failed sign-in attempts. Please wait 15 minutes and try again.";
const loginLimits = [
  rateLimit({ name: "supplier-login-ip-email", windowMs: FIFTEEN_MINUTES, max: 5, key: emailKey, countWhen: (s) => s === 401, message: signInMessage }),
  rateLimit({ name: "supplier-login-email", windowMs: FIFTEEN_MINUTES, max: 20, key: emailKey, byIp: false, countWhen: (s) => s === 401, message: signInMessage }),
];
const registerLimit = rateLimit({
  name: "supplier-register",
  windowMs: 60 * 60 * 1000,
  max: 5,
  countWhen: (s) => s < 400,
  message: "Too many registrations from this network. Please try again later.",
});

const origin = (req) => req.get("origin") || `${req.protocol}://${req.get("host")}`;

// ── Public (supplier side) ─────────────────────────────────────────────────
router.get("/registration-status", asyncHandler(async (_req, res) => {
  res.json(await service.registrationStatus());
}));
router.post("/register", registerLimit, asyncHandler(async (req, res) => {
  res.status(201).json(await service.register(req.body));
}));
router.post("/login", ...loginLimits, asyncHandler(async (req, res) => {
  res.json(await service.login(req.body));
}));

// ── Signed-in supplier ─────────────────────────────────────────────────────
router.get("/me", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await service.me(req.supplierAccount));
}));
router.put("/me", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await service.updateContact(req.supplierAccount, req.body));
}));
router.post("/change-password", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await service.changePassword(req.supplierAccount, req.body));
}));

// ── Supply branch (staff) ──────────────────────────────────────────────────
const staff = Router();
staff.use(authenticate);
staff.get("/", asyncHandler(async (req, res) => {
  res.json(await service.overview(req.user));
}));
staff.put("/self-registration", asyncHandler(async (req, res) => {
  res.json(await service.setSelfRegistration(req.user, !!req.body?.enabled));
}));
staff.post("/logins", asyncHandler(async (req, res) => {
  res.status(201).json(await service.createLogin(req.user, Number(req.body?.supplier_id), origin(req)));
}));
staff.post("/logins/:id/reset-password", asyncHandler(async (req, res) => {
  res.json(await service.resetPassword(req.user, Number(req.params.id), origin(req)));
}));
staff.post("/logins/:id/disable", asyncHandler(async (req, res) => {
  res.json(await service.setLoginEnabled(req.user, Number(req.params.id), false));
}));
staff.post("/logins/:id/enable", asyncHandler(async (req, res) => {
  res.json(await service.setLoginEnabled(req.user, Number(req.params.id), true));
}));
staff.post("/registrations/:id/approve", asyncHandler(async (req, res) => {
  res.json(await service.approve(req.user, Number(req.params.id), req.body, origin(req)));
}));
staff.post("/registrations/:id/reject", asyncHandler(async (req, res) => {
  res.json(await service.reject(req.user, Number(req.params.id), req.body?.reason));
}));
router.use("/manage", staff);

export default router;
