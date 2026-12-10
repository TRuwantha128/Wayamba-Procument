import { Router } from "../http/router.js";
import { query } from "../config/db.js";
import authRoutes from "./authRoutes.js";
import requestRoutes from "./requestRoutes.js";
import specificationRoutes from "./specificationRoutes.js";
import approvalRoutes from "./approvalRoutes.js";
import procurementRoutes from "./procurementRoutes.js";
import dashboardRoutes from "./dashboardRoutes.js";
import notificationRoutes from "./notificationRoutes.js";
import messageRoutes from "./messageRoutes.js";
import quotationRoutes from "./Quotationroutes.js";
import tecBoardRoutes from "./tecBoardRoutes.js";
import supplierRoutes from "./supplierRoutes.js";
import committeeReportRoutes from "./committeeReportRoutes.js";
import reportRoutes from "./reportRoutes.js";
import adminRoutes from "./adminRoutes.js";
import urgentRoutes from "./urgentRoutes.js";
import budgetRoutes from "./budgetRoutes.js";
import deliveryRoutes from "./deliveryRoutes.js";
import setupRoutes from "./setupRoutes.js";
import supplierPortalRoutes from "./supplierPortalRoutes.js";
import gatePassRoutes from "./gatePassRoutes.js";
import securityRoutes from "./securityRoutes.js";
  

const router = Router();

router.get("/health", async (req, res) => {
  const started = Date.now();
  try {
    await query("SELECT 1");
    res.json({ ok: true, database: "up", latency_ms: Date.now() - started, time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, database: "down", time: new Date().toISOString() });
  }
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
router.use("/urgent", urgentRoutes);  
router.use("/budgets", budgetRoutes);
router.use("/deliveries", deliveryRoutes);
router.use("/setup", setupRoutes);
router.use("/supplier-portal", supplierPortalRoutes);
router.use("/gate-passes", gatePassRoutes);
router.use("/security", securityRoutes);

export default router;