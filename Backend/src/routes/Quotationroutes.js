import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { authenticate } from "../middleware/auth.js";
import { quotationController } from "../controllers/Quotationcontroller.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const uploadDir = path.join(__dirname, "../../uploads/quotations");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const BLOCKED_EXTENSIONS = [
  ".exe", ".bat", ".cmd", ".com", ".msi", ".scr", ".dll", ".sh", ".ps1",
  ".vbs", ".js", ".mjs", ".jar", ".html", ".htm", ".php", ".app", ".apk",
];

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  BLOCKED_EXTENSIONS.includes(ext)
    ? cb(new Error("Program and script files cannot be attached"), false)
    : cb(null, true);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 20 * 1024 * 1024 } });

const router = Router();

// Public route — serves document files directly
router.get("/documents/:docId", quotationController.serveDocument);

// All routes below require authentication
router.use(authenticate);

router.get("/jobs/:jobId/schedule", quotationController.getSchedule);
router.post("/jobs/:jobId/suppliers/:supplierId/quotation", upload.array("documents", 10), quotationController.saveQuotationEntry);
router.delete("/jobs/:jobId/documents/:docId", quotationController.deleteDocument);
router.post("/jobs/:jobId/add-winner", quotationController.addWinner);
router.delete("/jobs/:jobId/winners/:supplierId", quotationController.removeWinner);
router.get("/jobs/:jobId/schedule/excel", quotationController.downloadExcel);
router.get("/jobs/:jobId/suppliers/:supplierId/documents", quotationController.getSupplierDocuments);



export default router;