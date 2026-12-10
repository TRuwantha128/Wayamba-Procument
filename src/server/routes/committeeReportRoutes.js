

import { Router } from "../http/router.js";
import { committeeReportController } from "../controllers/committeeReportController.js";
import { deliveryController } from "../controllers/deliveryController.js";
import { authenticate } from "../middleware/auth.js";


const router = Router();

// Public delivery confirmation routes (NO auth — limited access by token)
router.get("/delivery/confirm/:token", deliveryController.getConfirmationByToken);
router.post("/delivery/confirm/:token", deliveryController.submitConfirmation);

router.use(authenticate);

router.post("/schedules/:scheduleId/generate", committeeReportController.generateReport);
router.get("/schedules/:scheduleId", committeeReportController.getReport);
router.get("/schedules/:scheduleId/download", committeeReportController.downloadReportHtml);

router.get("/pending", committeeReportController.getPendingForCommittee);
router.get("/history", committeeReportController.getCommitteeHistory);
router.get("/approvals/:approvalId", committeeReportController.getCommitteeApprovalDetail);
router.post("/approvals/:approvalId/decision", committeeReportController.submitCommitteeDecision);
router.get("/approved-for-po", committeeReportController.getCommitteeApprovedForPO);

// specific sub-routes BEFORE the generic :jobId route
router.post("/jobs/:jobId/generate-po", committeeReportController.generatePurchaseOrders);
router.get("/jobs/:jobId/download-po", committeeReportController.downloadPurchaseOrder);
router.get("/jobs/:jobId/pos-delivery-status", deliveryController.getPOsWithDeliveryStatus);
router.get("/jobs/:jobId", committeeReportController.getCommitteeApprovedJobDetail);

// PO-level delivery routes
router.post("/pos/:poId/send-delivery-link", deliveryController.sendDeliveryLink);
router.get("/pos/:poId/download-delivery-note", deliveryController.downloadDeliveryNote);
router.get("/jobs/:jobId/payment-vouchers", deliveryController.getPaymentVouchersByJob);
router.get("/pos/:poId/download-payment-voucher", deliveryController.downloadPaymentVoucher);
router.get("/pos/:poId/voucher-draft", deliveryController.getVoucherDraft);
router.post("/pos/:poId/vouchers", deliveryController.createVoucher);
router.get("/vouchers/next-number", deliveryController.nextVoucherNumber);
router.get("/voucher-object-codes", deliveryController.listObjectCodes);
router.post("/voucher-object-codes", deliveryController.addObjectCode);
router.delete("/voucher-object-codes/:id", deliveryController.removeObjectCode);
router.post("/pos/:poId/close", deliveryController.closeOrder);
router.get("/delivery-notes/:noteId/download", deliveryController.downloadDeliveryNoteById);
router.get("/payment-vouchers/:voucherId/download", deliveryController.downloadPaymentVoucher);

export default router;