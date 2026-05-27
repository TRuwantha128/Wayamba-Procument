import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { procurementController } from "../controllers/procurementController.js";
import { quotationController } from "../controllers/quotationController.js";
import { authenticate } from "../middleware/auth.js";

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

const fileFilter = (_req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/jpg", "application/pdf"];
  allowed.includes(file.mimetype)
    ? cb(null, true)
    : cb(new Error("Only JPG, PNG and PDF files are allowed"), false);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 10 * 1024 * 1024 } });

const router = Router();
router.use(authenticate);

router.post("/suppliers", procurementController.createSupplier);
router.get("/suppliers", procurementController.listSuppliers);
router.get("/jobs/assigned", procurementController.listAssignedJobs);
router.get("/jobs", procurementController.listJobs);
router.post("/jobs/bulk", procurementController.createBulkJob);
router.post("/requests/:requestId/start", procurementController.startJob);
router.post("/jobs/:jobId/assign-clerk", procurementController.assignClerk);
router.post("/jobs/:jobId/set-method", procurementController.setMethod);
router.post("/jobs/:jobId/select-category", procurementController.selectCategory);
router.post("/jobs/:jobId/select-suppliers", procurementController.selectSuppliers);
router.post("/jobs/:jobId/generate-letters", procurementController.generateLetters);
router.post("/generate-purchase-request", procurementController.generatePurchaseRequest);
router.get("/clerks", procurementController.listClerks);

router.get("/jobs/:jobId/schedule", quotationController.getSchedule);
router.post("/jobs/:jobId/suppliers/:supplierId/quotation", upload.array("documents", 5), quotationController.saveQuotationEntry);
router.post("/jobs/:jobId/add-winner", quotationController.addWinner);
router.delete("/jobs/:jobId/winners/:supplierId", quotationController.removeWinner);
router.get("/jobs/:jobId/schedule/excel", quotationController.downloadExcel);
router.get("/documents/:docId", quotationController.serveDocument);
router.post("/jobs/:jobId/send-to-tec-board", procurementController.sendScheduleToTecBoard);


export default router;