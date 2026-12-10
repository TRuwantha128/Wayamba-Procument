import { Router } from "../http/router.js";
import multer from "multer";
import path from "path";
import { procurementController } from "../controllers/procurementController.js";
import { repeatOrderController } from "../controllers/repeatOrderController.js";
import { quotationController } from "../controllers/Quotationcontroller.js";
import { authenticate } from "../middleware/auth.js";
import { uploadDir as storageUploadDir, persistUploads } from "../utils/storage.js";


const uploadDir = storageUploadDir("quotations");

// Each supplier's quotation letter (PDF made in the browser), field name letter_<supplierId>.
const letterMulter = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageUploadDir("quotation-letters")),
    filename: (_req, _file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}.pdf`),
  }),
  fileFilter: (_req, file, cb) =>
    /^letter_\d+$/.test(file.fieldname) && file.mimetype === "application/pdf"
      ? cb(null, true)
      : cb(Object.assign(new Error("Quotation letters must be PDF files"), { status: 400 }), false),
  limits: { fileSize: 15 * 1024 * 1024, files: 60 },
});
const letterUpload = (req, res, next) =>
  letterMulter.any()(req, res, (err) => {
    if (err) return res.status(400).json({ message: err.code === "LIMIT_FILE_SIZE" ? "A letter file is too large" : err.message || "Upload failed" });
    return persistUploads(req, res, next);
  });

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
    ? cb(Object.assign(new Error("Program and script files cannot be attached"), { status: 400 }), false)
    : cb(null, true);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 20 * 1024 * 1024 } });

const router = Router();
router.use(authenticate);

router.post("/suppliers", procurementController.createSupplier);
router.get("/suppliers", procurementController.listSuppliers);
router.get("/jobs/assigned", procurementController.listAssignedJobs);
router.get("/jobs", procurementController.listJobs);
router.post("/jobs/bulk", procurementController.createBulkJob);
router.get("/repeat-orders/candidates", repeatOrderController.candidates);
router.get("/repeat-orders", repeatOrderController.list);
router.post("/repeat-orders", repeatOrderController.create);
router.post("/repeat-orders/:jobId/decision", repeatOrderController.decide);
router.get("/repeat-orders/:jobId/report", repeatOrderController.report);
router.post("/requests/:requestId/start", procurementController.startJob);
router.post("/jobs/:jobId/assign-clerk", procurementController.assignClerk);
router.post("/jobs/:jobId/set-method", procurementController.setMethod);
router.post("/jobs/:jobId/select-category", procurementController.selectCategory);
router.post("/jobs/:jobId/select-suppliers", procurementController.selectSuppliers);
router.post("/jobs/:jobId/generate-letters", letterUpload, procurementController.generateLetters);
router.post("/generate-purchase-request", procurementController.generatePurchaseRequest);
router.get("/clerks", procurementController.listClerks);

router.get("/jobs/:jobId/schedule", quotationController.getSchedule);
router.post("/jobs/:jobId/suppliers/:supplierId/quotation", upload.array("documents", 10), persistUploads, quotationController.saveQuotationEntry);
router.delete("/jobs/:jobId/documents/:docId", quotationController.deleteDocument);
router.post("/jobs/:jobId/add-winner", quotationController.addWinner);
router.delete("/jobs/:jobId/winners/:supplierId", quotationController.removeWinner);
router.get("/jobs/:jobId/schedule/excel", quotationController.downloadExcel);
router.get("/documents/:docId", quotationController.serveDocument);
router.post("/jobs/:jobId/send-to-tec-board", procurementController.sendScheduleToTecBoard);


export default router;