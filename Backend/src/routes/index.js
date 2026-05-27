import { Router } from "express";
import authRoutes from "./authRoutes.js";
import requestRoutes from "./requestRoutes.js";
import specificationRoutes from "./specificationRoutes.js";
import approvalRoutes from "./approvalRoutes.js";
import procurementRoutes from "./procurementRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import messageRoutes from "./messageRoutes.js";
import quotationRoutes from "./quotationRoutes.js";
import tecBoardRoutes from "./tecBoardRoutes.js";
import supplierRoutes from "./supplierRoutes.js";
import committeeReportRoutes from "./committeeReportRoutes.js";
import reportRoutes from "./reportRoutes.js";
import adminRoutes from "./adminRoutes.js";
  

const router = Router();

router.get("/health", (req, res) => {
  res.json({ ok: true });
});

router.use("/quotation", quotationRoutes);
router.use("/auth", authRoutes);
router.use("/requests", requestRoutes);
router.use("/specifications", specificationRoutes);
router.use("/approvals", approvalRoutes);
router.use("/procurement", procurementRoutes);
router.use("/tec-board", tecBoardRoutes);
router.use("/suppliers", supplierRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationRoutes);
router.use("/messages", messageRoutes);
router.use("/committee-reports", committeeReportRoutes);
router.use("/reports", reportRoutes);
router.use("/admin", adminRoutes);  

export default router;