import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { requestController } from "../controllers/requestController.js";
import { authenticate } from "../middleware/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const uploadDir = path.join(__dirname, "../../uploads/requests");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
  },
});

// Supporting documents can be almost anything a department already has on
// file — specs, drawings, scanned approvals, photos, price lists. The list
// below is an allow-list by extension so that formats whose MIME type is
// reported inconsistently by browsers (.dwg, .docx) still get through, while
// anything executable is refused.
const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc", ".docx", ".odt", ".rtf", ".txt",
  ".xls", ".xlsx", ".ods", ".csv",
  ".ppt", ".pptx", ".odp",
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff",
  ".dwg", ".dxf",
  ".zip", ".rar", ".7z",
];

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_EXTENSIONS.includes(ext)) return cb(null, true);
  cb(
    new Error(
      `File type "${ext || "unknown"}" is not allowed. Allowed: documents, spreadsheets, presentations, images, drawings and archives.`
    ),
    false
  );
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
});

// Turn multer rejections (bad type, file too large) into a 400 with a readable
// message instead of letting them fall through as a generic 500.
const uploadAttachments = (req, res, next) => {
  upload.array("files", 10)(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Each file must be 15 MB or smaller"
        : err.code === "LIMIT_FILE_COUNT"
        ? "You can upload a maximum of 10 files at a time"
        : err.message || "File upload failed";
    return res.status(400).json({ message });
  });
};

const router = Router();

router.use(authenticate);

router.post("/", requestController.create);
router.get("/mine", requestController.mine);
router.get("/assigned/specification", requestController.assignedForChecker);
router.get("/assigned/specifications", requestController.assignedForChecker);
router.get("/approved/without-jobs", requestController.approvedWithoutJobs);

// ── Supporting documents ────────────────────────────────────────────────────
// Declared before "/:id" so that "attachments" is never read as a request id.
router.get("/attachments/:attachmentId/download", requestController.downloadAttachment);
router.delete("/attachments/:attachmentId", requestController.deleteAttachment);
router.post("/:id/attachments", uploadAttachments, requestController.uploadAttachments);
router.get("/:id/attachments", requestController.listAttachments);
router.get("/:id/item-progress", requestController.itemProgress);

router.get("/:id", requestController.getById);
router.put("/:id", requestController.update);
router.get("/vc/all", requestController.vcAllRequests);

export default router;
