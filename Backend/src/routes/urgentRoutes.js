import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { urgentProcurementController as c } from "../controllers/urgentProcurementController.js";
import { authenticate } from "../middleware/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, "../../uploads/urgent");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt",
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff",
];

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) return cb(null, true);
    cb(new Error(`File type "${ext || "unknown"}" is not allowed. Use PDF, Word, Excel or an image.`), false);
  },
  limits: { fileSize: 15 * 1024 * 1024, files: 5 },
});

const withFiles = (req, res, next) => {
  upload.array("files", 5)(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === "LIMIT_FILE_SIZE" ? "Each file must be 15 MB or smaller"
      : err.code === "LIMIT_FILE_COUNT" ? "You can upload up to 5 files at a time"
      : err.message || "File upload failed";
    return res.status(400).json({ message });
  });
};

const router = Router();
router.use(authenticate);

router.get("/queue", c.queue);
router.get("/assigned", c.assigned);
router.get("/files/:fileId/download", c.download);
router.delete("/files/:fileId", c.removeFile);

router.get("/:requestId", c.get);
router.put("/:requestId/quotation", withFiles, c.saveQuotation);
router.post("/:requestId/suppliers", c.registerSupplier);
router.put("/:requestId/delivery", withFiles, c.saveDelivery);
router.post("/:requestId/confirm-receipt", c.confirmReceipt);
router.post("/:requestId/submit", c.submit);
router.post("/:requestId/assign", c.assignClerk);
router.post("/:requestId/return", c.returnToRequester);
router.post("/:requestId/po", withFiles, c.generatePo);
router.get("/:requestId/po/download", c.downloadPo);
router.get("/:requestId/voucher-draft", c.voucherDraft);
router.post("/:requestId/voucher", c.createVoucher);
router.post("/:requestId/complete", c.complete);

export default router;
