import { Router } from "../http/router.js";
import reportController from "../controllers/reportController.js";
import { authenticate, requirePermission } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.use(authenticate);
router.use(requirePermission('VIEW_REPORTS'));

router.get('/filter-options', asyncHandler(reportController.getFilterOptions));
router.get('/quarterly', asyncHandler(reportController.getQuarterlyReport));
router.get('/annual', asyncHandler(reportController.getAnnualReport));
router.get('/quarterly/export/pdf', asyncHandler(reportController.exportQuarterlyPDF));
router.get('/quarterly/export/excel', asyncHandler(reportController.exportQuarterlyExcel));
router.get('/annual/export/pdf', asyncHandler(reportController.exportAnnualPDF));
router.get('/annual/export/excel', asyncHandler(reportController.exportAnnualExcel));

export default router;