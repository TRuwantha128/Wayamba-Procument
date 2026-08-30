import { committeeReportRepository } from "../repositories/committeeReportRepository.js";
import { ApiError } from "../utils/apiError.js";
import { tecBoardRepository } from "../repositories/tecBoardRepository.js";
import { notificationService } from "./notificationService.js";
import { userRepository } from "../repositories/userRepository.js";
import * as db from "../config/db.js";
const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const canManagePurchaseOrders = (user) =>
  hasPerm(user, "MANAGE_PURCHASE_ORDERS");
const canViewAllPurchaseOrders = (user) =>
  hasPerm(user, "VIEW_ALL_PURCHASE_ORDERS");

const MINOR_THRESHOLD = 10_000_000;

export const committeeReportService = {
  async generateCommitteeReport(user, scheduleId, { reportPageFrom, reportPageTo } = {}) {
    const schedule = await tecBoardRepository.findScheduleById(scheduleId);
    if (!schedule) {
      throw new ApiError(404, "TEC schedule not found");
    }

    const existing = await committeeReportRepository.getCommitteeReportByScheduleId(scheduleId);
    if (existing) {
      const existingApproval = await committeeReportRepository.getCommitteeApprovalByReportId(existing.id);
      if (existingApproval && existingApproval.status !== "PENDING") {
        const existingData = typeof existing.report_data === "string"
          ? JSON.parse(existing.report_data)
          : existing.report_data;
        return {
          id: existing.id,
          scheduleId: existing.tec_schedule_id,
          data: existingData,
          generatedAt: existing.generated_at,
          committeeType: existingData.committeeType,
          alreadyExisted: true,
        };
      }
      await committeeReportRepository.deleteCommitteeReportById(existing.id);
    }

    const scheduleInfo = await committeeReportRepository.getScheduleInfo(scheduleId);
    const items = await committeeReportRepository.getItemsByJob(schedule.job_id);
    const itemDecisions = await committeeReportRepository.getTecItemDecisions(scheduleId);
    const suppliers = await committeeReportRepository.getSuppliersByJob(schedule.job_id);

    const recommendedSuppliers = [];
    const rejectedSuppliers = [];
    const supplierTotals = {};

    // If no TEC item decisions, fall back to job_winners + supplier_item_prices
    if (itemDecisions.length === 0) {
      const { rows: winners } = await db.query(
        `SELECT jw.supplier_id, s.name as supplier_name, s.email,
                sip.purchase_request_id, ri.item_name, sip.unit_price,
                sip.quantity as sip_quantity, sip.total_price,
                sip.vat_percentage, sip.vat_received
         FROM job_winners jw
         JOIN suppliers s ON s.id = jw.supplier_id
         JOIN supplier_item_prices sip ON sip.supplier_id = jw.supplier_id AND sip.job_id = jw.job_id
         JOIN request_items ri ON ri.purchase_request_id = sip.purchase_request_id
         WHERE jw.job_id = $1`,
        [schedule.job_id]
      );
      for (const w of winners) {
        const unitPrice = parseFloat(w.unit_price || 0);
        const quantity = parseFloat(w.sip_quantity || 1);
        const totalPrice = parseFloat(w.total_price || unitPrice * quantity);
        const key = w.supplier_id;
        recommendedSuppliers.push({
          supplierId: w.supplier_id,
          supplierName: w.supplier_name,
          supplierEmail: w.email,
          itemName: w.item_name,
          quantity,
          unitPrice,
          totalPrice,
          vatPercentage: parseFloat(w.vat_percentage || 0),
          vatReceived: !!w.vat_received,
        });
        if (!supplierTotals[key]) {
          supplierTotals[key] = { supplierId: w.supplier_id, supplierName: w.supplier_name, total: 0 };
        }
        supplierTotals[key].total += totalPrice;
      }
    }

    itemDecisions.forEach((decision) => {
  const isRecommended = decision.decision === "RECOMMENDED";
  const unitPrice = parseFloat(decision.unit_price || 0);
  const quantity = parseFloat(decision.sip_quantity || decision.item_quantity || 1);
  const totalPrice = parseFloat(decision.total_price || (unitPrice * quantity));
  const supplierKey = decision.supplier_id;

  if (isRecommended) {
    recommendedSuppliers.push({
      supplierId: decision.supplier_id,
      supplierName: decision.supplier_name,
      supplierEmail: decision.email,
      itemId: decision.purchase_request_id,
      itemName: decision.item_name,
      quantity,
      unitPrice,
      totalPrice,
      vatPercentage: parseFloat(decision.vat_percentage || 0),
      vatReceived: !!decision.vat_received,
    });
    if (!supplierTotals[supplierKey]) {
      supplierTotals[supplierKey] = {
        supplierId: decision.supplier_id,
        supplierName: decision.supplier_name,
        total: 0,
      };
    }
    supplierTotals[supplierKey].total += totalPrice;
  } else {
    rejectedSuppliers.push({
      supplierId: decision.supplier_id,
      supplierName: decision.supplier_name,
      itemId: decision.purchase_request_id,
      itemName: decision.item_name,
      status: decision.decision,
      remarks: decision.remarks || "—",
    });
  }
});

    const totalAmountJob = Object.values(supplierTotals).reduce(
      (sum, s) => sum + s.total,
      0
    );

    const committeeType = totalAmountJob >= MINOR_THRESHOLD ? "MAJOR" : "MINOR";
    const responseStats = await committeeReportRepository.getSupplierResponseStats(schedule.job_id);

    const reportData = {
      jobNumber: scheduleInfo.job_number,
      itemsTitle: items.map((i) => i.item_name).join(", "),
      suppliersCalled: responseStats.called,
      suppliersResponded: responseStats.responded,
      tecReportPageFrom: reportPageFrom || "",
      tecReportPageTo: reportPageTo || "",
      procurementMethod: scheduleInfo.procurement_method,
      requesterName: scheduleInfo.requester_name,
      requesterEmail: scheduleInfo.requester_email,
      status: scheduleInfo.tec_decision_status,
      decisionNotes: scheduleInfo.tec_decision_notes,
      decidedBy: scheduleInfo.decided_by_name,
      decidedAt: scheduleInfo.decided_at,
      committeeType,
      items: items.map((item) => ({
        id: item.id,
        name: item.item_name,
        quantity: item.quantity,
        description: item.item_description,
      })),
      recommendedSuppliers,
      rejectedSuppliers,
      supplierTotals: Object.values(supplierTotals),
      totalAmountJob,
      generatedAt: new Date().toISOString(),
    };

    const savedReport = await committeeReportRepository.createCommitteeReport(
      scheduleId,
      reportData
    );

    await committeeReportRepository.createCommitteeApproval(
      savedReport.id,
      committeeType
    );

    const roleToNotify =
      committeeType === "MAJOR" ? "MAJOR_COMMITTEE_MEMBER" : "MINOR_COMMITTEE_MEMBER";

    const committeeMembers = await userRepository.findByRole(roleToNotify);
    if (committeeMembers.length > 0) {
      await notificationService.notifyUsers(
        committeeMembers.map((u) => u.id),
        {
          eventType: "COMMITTEE_REPORT_PENDING",
          subject: `Committee report pending review — ${scheduleInfo.job_number}`,
          message: `A committee report for job ${scheduleInfo.job_number} (MYR ${totalAmountJob.toFixed(2)}) has been submitted for ${committeeType} Committee review.`,
        }
      );
    }

    return {
      id: savedReport.id,
      scheduleId: savedReport.tec_schedule_id,
      data: reportData,
      generatedAt: savedReport.generated_at,
      committeeType,
    };
  },

  async getCommitteeReport(user, scheduleId) {
    const saved = await committeeReportRepository.getCommitteeReportByScheduleId(scheduleId);
    if (!saved) {
      throw new ApiError(404, "Committee report not found for this schedule");
    }
    return {
      id: saved.id,
      scheduleId: saved.tec_schedule_id,
      data: typeof saved.report_data === "string"
        ? JSON.parse(saved.report_data)
        : saved.report_data,
      generatedAt: saved.generated_at,
    };
  },

 async getReportAsJson(user, scheduleId) {
    return this.generateCommitteeReport(user, scheduleId);
  },

  async getPendingForCommittee(user) {
    const roleToType = {
      MINOR_COMMITTEE_MEMBER: "MINOR",
      MAJOR_COMMITTEE_MEMBER: "MAJOR",
    };
    const committeeType = roleToType[user.role];
    if (!committeeType) {
      throw new ApiError(403, "Not a committee member");
    }
    const rows = await committeeReportRepository.getPendingCommitteeApprovals(committeeType);
    return rows.map((r) => ({
      approvalId: r.id,
      reportId: r.committee_report_id,
      committeeType: r.committee_type,
      status: r.status,
      jobNumber: r.job_number,
      procurementMethod: r.procurement_method,
      totalAmountJob: r.report_data?.totalAmountJob ?? JSON.parse(r.report_data || "{}").totalAmountJob,
      generatedAt: r.generated_at,
      scheduleId: r.tec_schedule_id,
    }));
  },
async getCommitteeHistory(user) {
  if (!hasPerm(user, "VIEW_COMMITTEE_HISTORY")) {
    throw new ApiError(403, "You don't have permission to view committee history");
  }
  const roleToType = {
    MINOR_COMMITTEE_MEMBER: "MINOR",
    MAJOR_COMMITTEE_MEMBER: "MAJOR",
  };
  const committeeType = roleToType[user.role];
  if (!committeeType) {
    throw new ApiError(403, "Not a committee member");
  }
  const rows = await committeeReportRepository.getDecidedCommitteeApprovals(committeeType);
  return rows.map((r) => ({
    approvalId: r.id,
    reportId: r.committee_report_id,
    committeeType: r.committee_type,
    status: r.status,
    decision: r.decision,
    decidedAt: r.decided_at,
    jobNumber: r.job_number,
    procurementMethod: r.procurement_method,
    totalAmountJob: r.report_data?.totalAmountJob ?? JSON.parse(r.report_data || "{}").totalAmountJob,
    generatedAt: r.generated_at,
    scheduleId: r.tec_schedule_id,
  }));
},
  async getCommitteeApprovalDetail(user, approvalId) {
    const approval = await committeeReportRepository.getCommitteeApprovalById(approvalId);
    if (!approval) {
      throw new ApiError(404, "Committee approval not found");
    }
    const reportData = typeof approval.report_data === "string"
      ? JSON.parse(approval.report_data)
      : approval.report_data;

    return {
      approvalId: approval.id,
      reportId: approval.report_id,
      committeeType: approval.committee_type,
      status: approval.status,
      jobNumber: approval.job_number,
      procurementMethod: approval.procurement_method,
      scheduleId: approval.tec_schedule_id,
      generatedAt: approval.generated_at,
      reportData,
    };
  },

  async submitCommitteeDecision(user, approvalId, decision, notes) {
    if (!hasPerm(user, "COMMITTEE_ACCESS")) {
      throw new ApiError(403, "Only committee members can submit decisions");
    }

    const allowedDecisions = ["APPROVED", "REJECTED", "CLARIFICATION_REQUESTED", "RECOMMEND_AMENDMENT"];
    if (!allowedDecisions.includes(decision)) {
      throw new ApiError(400, "Invalid decision");
    }

    const approval = await committeeReportRepository.getCommitteeApprovalById(approvalId);
    if (!approval) {
      throw new ApiError(404, "Committee approval not found");
    }
    if (approval.status !== "PENDING") {
      throw new ApiError(400, "Decision already submitted for this report");
    }

    const updated = await committeeReportRepository.submitCommitteeDecision(
      approval.committee_report_id,
      user.id,
      decision,
      notes
    );

    const reportData = typeof approval.report_data === "string"
      ? JSON.parse(approval.report_data)
      : approval.report_data;

    const jobNumber = approval.job_number;

    if (decision === "APPROVED") {
        await committeeReportRepository.updateJobStatusToCommitteeApproved(approval.job_id);
      const supplyUsers = await userRepository.findByRole("SUPPLY_BRANCH");
      if (supplyUsers.length > 0) {
        await notificationService.notifyUsers(
          supplyUsers.map((u) => u.id),
          {
            eventType: "COMMITTEE_APPROVED_PURCHASE_ORDER",
            subject: `Committee approved — Purchase Order required (${jobNumber})`,
            message: `The ${approval.committee_type} Committee has approved job ${jobNumber}. Please proceed with Purchase Order generation.`,
          }
        );
      }
    } else if (decision === "REJECTED") {
      const clerkUsers = await userRepository.findByRole("SUBJECT_CLERK");
      const supplyUsers = await userRepository.findByRole("SUPPLY_BRANCH");
      const notifyIds = [
        ...clerkUsers.map((u) => u.id),
        ...supplyUsers.map((u) => u.id),
      ];
      if (notifyIds.length > 0) {
        await notificationService.notifyUsers(notifyIds, {
          eventType: "COMMITTEE_REJECTED",
          subject: `Committee rejected job ${jobNumber}`,
          message: `The ${approval.committee_type} Committee has rejected job ${jobNumber}. Reason: ${notes || "No reason provided"}.`,
        });
      }
    } else if (decision === "CLARIFICATION_REQUESTED" || decision === "RECOMMEND_AMENDMENT") {
      const { rows: requesterRows } = await db.query(
        `SELECT DISTINCT pr.requester_id
         FROM jobs j
         JOIN job_items ji ON ji.job_id = j.id
         JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
         WHERE j.id = $1`,
        [approval.job_id]
      );
      const requesterIds = requesterRows.map((r) => r.requester_id);
      if (requesterIds.length > 0) {
        await notificationService.notifyUsers(requesterIds, {
          eventType: "COMMITTEE_APPROVED",
          subject: `Your procurement request has been approved — ${jobNumber}`,
          message: `Good news! The ${approval.committee_type} Committee has approved your procurement request for job ${jobNumber}. The Supply Branch will now proceed with Purchase Order generation.`,
        });
      }
    }

    return {
      approvalId: updated.id,
      decision: updated.decision,
      status: updated.status,
      decidedAt: updated.decided_at,
    };
  },
  async getCommitteeApprovedForPO(user) {
  if (!canManagePurchaseOrders(user)) {
    throw new ApiError(403, "You don't have permission to access this");
  }
  const clerkScope = canViewAllPurchaseOrders(user) ? null : user.id;
  const rows = await committeeReportRepository.getCommitteeApprovedJobs(clerkScope);
  return rows.map((r) => {
    const reportData = typeof r.report_data === "string"
      ? JSON.parse(r.report_data)
      : r.report_data;
    return {
      jobId: r.id,
      jobNumber: r.job_number,
      procurementMethod: r.procurement_method,
      status: r.status,
      approvalId: r.approval_id,
      committeeType: r.committee_type,
      decidedAt: r.decided_at,
      decisionNotes: r.decision_notes,
      decidedBy: r.decided_by_name,
      scheduleId: r.schedule_id,
      reportData,
    };
  });
},
async generatePurchaseOrders(user, jobId, { deliveryLocation, requestingOffice, deliveryDeadline, paymentTerms, notes }) {
  if (!canManagePurchaseOrders(user)) {
    throw new ApiError(403, "You don't have permission to generate purchase orders");
  }

  const clerkScope = canViewAllPurchaseOrders(user) ? null : user.id;
  const rows = await committeeReportRepository.getCommitteeApprovedJobs(clerkScope);
  const job = rows.find((r) => String(r.id) === String(jobId));
  if (!job) {
    throw new ApiError(404, "Job not found or not approved");
  }

  const reportData = typeof job.report_data === "string"
    ? JSON.parse(job.report_data)
    : job.report_data;

  const supplierTotals = reportData.supplierTotals || [];
  const recommendedSuppliers = reportData.recommendedSuppliers || [];

  const createdPOs = [];

  for (const supplier of supplierTotals) {
    const supplierItems = recommendedSuppliers.filter(
      (s) => s.supplierId === supplier.supplierId
    );

    const poNumber = await committeeReportRepository.generatePoNumber(job.job_number);

    const { rows: supplierRows } = await db.query(
      `SELECT address, mobile_no FROM suppliers WHERE id = $1`,
      [supplier.supplierId]
    );
    const supplierInfo = supplierRows[0] || {};

    const po = await committeeReportRepository.createPurchaseOrder({
      poNumber,
      jobId: job.id,
      supplierId: supplier.supplierId,
      supplierName: supplier.supplierName,
      supplierEmail: supplierItems[0]?.supplierEmail || "",
      supplierAddress: supplierInfo.address || "",
      supplierMobile: supplierInfo.mobile_no || "",
      deliveryLocation,
      requestingOffice,
      deliveryDeadline,
      paymentTerms,
      notes,
      items: supplierItems,
      totalAmount: supplier.total,
      generatedBy: user.id,
    });

    createdPOs.push(po);
  }

  await committeeReportRepository.updateJobStatusToCommitteeApproved(jobId);
  await db.query(
    `UPDATE jobs SET status = 'PO_GENERATED' WHERE id = $1`,
    [jobId]
  );

  const supplyUsers = await userRepository.findByRole("SUPPLY_BRANCH");
  const clerkUsers = await userRepository.findByRole("SUBJECT_CLERK");
  const notifyIds = [
    ...supplyUsers.map((u) => u.id),
    ...clerkUsers.map((u) => u.id),
  ];
  if (notifyIds.length > 0) {
    await notificationService.notifyUsers(notifyIds, {
      eventType: "PURCHASE_ORDER_GENERATED",
      subject: `Purchase Orders generated for job ${job.job_number}`,
      message: `${createdPOs.length} Purchase Order(s) have been generated for job ${job.job_number}.`,
    });
  }

  return createdPOs;
},
async getCommitteeApprovedJobDetail(user, jobId) {
  if (!canManagePurchaseOrders(user)) {
    throw new ApiError(403, "You don't have permission to access this");
  }
  const r = await committeeReportRepository.getCommitteeApprovedJobById(jobId);
  if (!r) throw new ApiError(404, "Job not found");
  const reportData = typeof r.report_data === "string"
    ? JSON.parse(r.report_data)
    : r.report_data;
  return {
    jobId: r.id,
    jobNumber: r.job_number,
    procurementMethod: r.procurement_method,
    status: r.status,
    approvalId: r.approval_id,
    committeeType: r.committee_type,
    decidedAt: r.decided_at,
    decisionNotes: r.decision_notes,
    decidedBy: r.decided_by_name,
    scheduleId: r.schedule_id,
    reportData,
  };
},
};