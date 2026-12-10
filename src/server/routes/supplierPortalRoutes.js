import { Router } from "../http/router.js";
import multer from "multer";
import path from "path";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authenticate } from "../middleware/auth.js";
import { authenticateSupplier } from "../middleware/supplierAuth.js";
import { rateLimit, emailKey } from "../middleware/rateLimit.js";
import { supplierPortalService as service } from "../services/supplierPortalService.js";
import { supplierMessageService as messages } from "../services/supplierMessageService.js";
import { supplierQuotationService as quotations } from "../services/supplierQuotationService.js";
import { gatePassService as gatePasses } from "../services/gatePassService.js";
import { supplierPushService as push } from "../services/supplierPushService.js";
import { uploadDir, persistUploads, sendFromStorage } from "../utils/storage.js";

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

const BLOCKED_EXTENSIONS = [
  ".exe", ".bat", ".cmd", ".com", ".msi", ".scr", ".dll", ".sh", ".ps1",
  ".vbs", ".js", ".mjs", ".jar", ".html", ".htm", ".php", ".app", ".apk",
];
const makeUpload = (folder) => multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir(folder)),
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname || "").toLowerCase()}`),
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (BLOCKED_EXTENSIONS.includes(ext)) return cb(Object.assign(new Error("Program and script files cannot be attached"), { status: 400 }), false);
    return cb(null, true);
  },
  limits: { fileSize: 20 * 1024 * 1024 },
});
const uploads = { "supplier-messages": makeUpload("supplier-messages"), quotations: makeUpload("quotations") };
const withFiles = (max, folder = "supplier-messages") => (req, res, next) =>
  uploads[folder].array("files", max)(req, res, (err) => {
    if (!err) return persistUploads(req, res, next);
    const message =
      err.code === "LIMIT_FILE_SIZE" ? "Each file must be 20 MB or smaller"
      : err.code === "LIMIT_UNEXPECTED_FILE" ? `You can attach up to ${max} files`
      : err.message || "File upload failed";
    return res.status(400).json({ message });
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
router.get("/messages", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await messages.inbox(req.supplierAccount));
}));
router.get("/messages/summary", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await messages.summary(req.supplierAccount));
}));
router.get("/messages/:id", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await messages.open(req.supplierAccount, Number(req.params.id)));
}));
router.post("/messages/:id/replies", authenticateSupplier, withFiles(5), asyncHandler(async (req, res) => {
  res.status(201).json(await messages.reply(req.supplierAccount, Number(req.params.id), req.body, req.files || []));
}));
router.get("/quotations", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await quotations.list(req.supplierAccount));
}));
router.get("/quotations/:jobId", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await quotations.detail(req.supplierAccount, Number(req.params.jobId)));
}));
router.post("/quotations/:jobId", authenticateSupplier, withFiles(10, "quotations"), asyncHandler(async (req, res) => {
  res.json(await quotations.submit(req.supplierAccount, Number(req.params.jobId), req.body, req.files || []));
}));
router.delete("/quotations/:jobId/documents/:docId", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await quotations.deleteDocument(req.supplierAccount, Number(req.params.jobId), Number(req.params.docId)));
}));
router.get("/quotations/:jobId/letter", authenticateSupplier, asyncHandler(async (req, res) => {
  const letter = await quotations.letterForSupplier(req.supplierAccount, Number(req.params.jobId));
  await sendFromStorage(res, letter.path, letter.name, req.query.download === "1");
}));
router.get("/quotation-files/:docId", authenticateSupplier, asyncHandler(async (req, res) => {
  const doc = await quotations.documentForSupplier(req.supplierAccount, Number(req.params.docId));
  await sendFromStorage(res, doc.file_path, doc.original_name, req.query.download === "1");
}));
router.get("/gate-passes", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await gatePasses.supplierList(req.supplierAccount));
}));
router.get("/gate-passes/:id", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await gatePasses.supplierPass(req.supplierAccount, Number(req.params.id)));
}));
router.get("/gate-passes/:id/qr.svg", authenticateSupplier, asyncHandler(async (req, res) => {
  res.type("image/svg+xml").send(await gatePasses.supplierQr(req.supplierAccount, Number(req.params.id)));
}));
router.get("/message-files/:fileId", authenticateSupplier, asyncHandler(async (req, res) => {
  const file = await messages.supplierFile(req.supplierAccount, Number(req.params.fileId));
  await sendFromStorage(res, file.file_path, file.original_name, req.query.download === "1");
}));

router.get("/notifications", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await push.listForSupplier(req.supplierAccount));
}));
router.post("/notifications/read", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await push.markRead(req.supplierAccount, req.body));
}));
router.get("/push/config", authenticateSupplier, asyncHandler(async (_req, res) => {
  res.json(await push.config());
}));
router.post("/push/devices", authenticateSupplier, asyncHandler(async (req, res) => {
  res.status(201).json(await push.register(req.supplierAccount, req.body, req.get("user-agent")));
}));
router.post("/push/devices/remove", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await push.unregister(req.supplierAccount, req.body));
}));
router.post("/push/test", authenticateSupplier, asyncHandler(async (req, res) => {
  res.json(await push.test(req.supplierAccount, req.body));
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
staff.get("/messages", asyncHandler(async (req, res) => {
  res.json(await messages.list(req.user));
}));
staff.get("/messages/unread-replies", asyncHandler(async (req, res) => {
  res.json(await messages.unreadReplies(req.user));
}));
staff.get("/messages/:id", asyncHandler(async (req, res) => {
  res.json(await messages.detail(req.user, Number(req.params.id)));
}));
staff.post("/messages", withFiles(10), asyncHandler(async (req, res) => {
  res.status(201).json(await messages.send(req.user, req.body, req.files || [], origin(req)));
}));
staff.get("/message-files/:fileId", asyncHandler(async (req, res) => {
  const file = await messages.staffFile(req.user, Number(req.params.fileId));
  await sendFromStorage(res, file.file_path, file.original_name, req.query.download === "1");
}));
staff.get("/quotations/:jobId/suppliers/:supplierId/letter", asyncHandler(async (req, res) => {
  const letter = await quotations.letterForStaff(req.user, Number(req.params.jobId), Number(req.params.supplierId));
  await sendFromStorage(res, letter.path, letter.name, req.query.download === "1");
}));
staff.put("/quotations/:jobId/suppliers/:supplierId/late", asyncHandler(async (req, res) => {
  res.json(await quotations.allowLate(req.user, Number(req.params.jobId), Number(req.params.supplierId), req.body, origin(req)));
}));
router.use("/manage", staff);

export default router;
