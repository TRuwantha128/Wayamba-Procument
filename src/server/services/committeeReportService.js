import { voucherRepository } from "../repositories/voucherRepository.js";
import { committeeReportRepository } from "../repositories/committeeReportRepository.js";
import { ApiError } from "../utils/apiError.js";
import { tecBoardRepository } from "../repositories/tecBoardRepository.js";
import { notificationService } from "./notificationService.js";
import { userRepository } from "../repositories/userRepository.js";
import * as db from "../config/db.js";
import { budgetService } from "./budgetService.js";
import { tecEvaluationRepository } from "../repositories/tecEvaluationRepository.js";
const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const canManagePurchaseOrders = (user) =>
  hasPerm(user, "MANAGE_PURCHASE_ORDERS");
const canViewAllPurchaseOrders = (user) =>
  hasPerm(user, "VIEW_ALL_PURCHASE_ORDERS");

const MINOR_THRESHOLD = 10_000_000;

const DECISION_OPTIONS = ["APPROVED", "REJECTED", "CLARIFICATION_REQUESTED", "RECOMMEND_AMENDMENT"];

const DECISION_LABEL = {
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CLARIFICATION_REQUESTED: "Clarification requested",
  RECOMMEND_AMENDMENT: "Amendment recommended",
};

const committeeTypeOf = (row) => {
  const memberType = String(row?.member_type || "").toUpperCase();
  if (memberType.includes("MAJOR")) return "MAJOR";
  if (memberType.includes("MINOR")) return "MINOR";
  const label = `${row?.role || ""} ${row?.role_label || ""}`.toUpperCase();
  return label.includes("MAJOR") ? "MAJOR" : "MINOR";
};

const getMajorThreshold = async () => {
  try {
    const row = await tecEvaluationRepository.getSetting("committee_major_threshold");
    const value = parseFloat(row?.setting_value);
    return Number.isFinite(value) && value > 0 ? value : MINOR_THRESHOLD;
  } catch {
    return MINOR_THRESHOLD;
  }
};

export const committeeReportService = {
  async generateCommitteeReport(user, scheduleId, { reportPageFrom, reportPageTo } = {}) {
    const schedule = await tecBoardRepository.findScheduleById(scheduleId);
    if (!schedule) {
      throw new ApiError(404, "TEC schedule not found");
    }
    if (schedule.tec_decision_status !== "APPROVED") {
      throw new ApiError(
        400,
        "The committee report can only be generated after every TEC member has submitted and all decisions agree."
      );
    }

    const existing = await committeeReportRepository.getCommitteeReportByScheduleId(scheduleId);
    if (existing) {
      const existingApproval = await committeeReportRepository.getCommitteeApprovalByReportId(existing.id);
      if (existingApproval && existingApproval.status === "APPROVED") {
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
                sip.purchase_request_id, sip.request_item_id, ri.item_name, sip.unit_price,
                sip.quantity as sip_quantity, sip.total_price,
                sip.vat_percentage, sip.vat_received
         FROM job_winners jw
         JOIN suppliers s ON s.id = jw.supplier_id
         JOIN supplier_item_prices sip ON sip.supplier_id = jw.supplier_id AND sip.job_id = jw.job_id
         JOIN request_items ri ON ri.id = sip.request_item_id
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
          itemId: w.purchase_request_id,
          requestItemId: w.request_item_id,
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
      requestItemId: decision.request_item_id,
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
      requestItemId: decision.request_item_id,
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

    const majorThreshold = await getMajorThreshold();
    const committeeType = totalAmountJob >= majorThreshold ? "MAJOR" : "MINOR";
    const responseStats = await committeeReportRepository.getSupplierResponseStats(schedule.job_id);
    const tecPanel = await committeeReportRepository.getTecPanel(scheduleId);
    const roundNo = tecPanel[0]?.round || 1;
    const itemsNotAwarded = items
      .filter((i) => !recommendedSuppliers.some((r) => Number(r.requestItemId) === Number(i.id)))
      .map((i) => ({ id: i.id, name: i.item_name, quantity: i.quantity }));

    const reportData = {
      jobNumber: scheduleInfo.job_number,
      itemsTitle: items.map((i) => i.item_name).join(", "),
      suppliersCalled: responseStats.called,
      suppliersResponded: responseStats.responded,
      tecReportPageFrom: reportPageFrom || "",
      tecReportPageTo: reportPageTo || "",
      tecReportRef: `TEC/${scheduleInfo.job_number}${roundNo > 1 ? `/R${roundNo}` : ""}`,
      tecMembers: tecPanel.map((m) => ({
        name: m.full_name,
        designation: m.designation,
        department: m.department,
        submittedAt: m.submitted_at,
      })),
      majorThreshold,
      itemsNotAwarded,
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
          entityId: schedule.job_id,
          subject: `Committee report pending review — ${scheduleInfo.job_number}`,
          message: `A committee report for job ${scheduleInfo.job_number} (Rs. ${totalAmountJob.toFixed(2)}) has been submitted for ${committeeType} Committee review.`,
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
    const data = typeof saved.report_data === "string"
      ? JSON.parse(saved.report_data)
      : saved.report_data;

    const approval = await committeeReportRepository.getCommitteeApprovalByReportId(saved.id);
    let committee = null;
    if (approval) {
      const state = await this.buildPanelState({ id: approval.id, committee_type: approval.committee_type });
      committee = {
        approvalId: approval.id,
        type: approval.committee_type,
        status: approval.status,
        decision: approval.decision,
        decisionNotes: approval.decision_notes,
        decidedAt: approval.decided_at,
        decidedBy: approval.decided_by_name,
        members: state.members.map((m) => ({
          name: m.name,
          designation: m.designation || m.roleLabel || null,
          decision: m.decision,
          decisionLabel: m.decisionLabel,
          notes: m.notes,
          decidedAt: m.decidedAt,
        })),
      };
    }

    return {
      id: saved.id,
      scheduleId: saved.tec_schedule_id,
      data: { ...data, committee },
      committee,
      generatedAt: saved.generated_at,
    };
  },

 async getReportAsJson(user, scheduleId) {
    return this.getCommitteeReport(user, scheduleId);
  },

  async getCommitteePanel(committeeType) {
    const rows = await committeeReportRepository.listActiveCommitteeUsers();
    return rows
      .filter((r) => committeeTypeOf(r) === committeeType)
      .map((r) => ({
        userId: Number(r.user_id),
        name: r.full_name,
        email: r.email,
        role: r.role,
        roleLabel: r.role_label,
        designation: r.designation,
        department: r.department,
      }));
  },

  async resolveMyCommitteeType(user) {
    if (!hasPerm(user, "COMMITTEE_ACCESS")) {
      throw new ApiError(403, "Not a committee member");
    }
    const rows = await committeeReportRepository.listActiveCommitteeUsers();
    const mine = rows.find((r) => Number(r.user_id) === Number(user.id));
    return committeeTypeOf(mine || { role: user.role });
  },

  async buildPanelState(approval) {
    const panel = await this.getCommitteePanel(approval.committee_type);
    const rows = await committeeReportRepository.getMemberDecisions(approval.id);
    const byUser = new Map(rows.map((r) => [Number(r.user_id), r]));

    const members = panel.map((m) => {
      const row = byUser.get(m.userId);
      return {
        ...m,
        decision: row?.decision || null,
        decisionLabel: row?.decision ? DECISION_LABEL[row.decision] : null,
        notes: row?.notes || null,
        decidedAt: row?.decided_at || null,
      };
    });

    const voted = members.filter((m) => m.decision);
    const values = [...new Set(voted.map((m) => m.decision))];

    return {
      members,
      assigned: members.length,
      submitted: voted.length,
      allSubmitted: members.length > 0 && voted.length === members.length,
      agreed: values.length === 1,
      conflict: members.length > 1 && voted.length === members.length && values.length > 1,
    };
  },

  async getPendingForCommittee(user) {
    const committeeType = await this.resolveMyCommitteeType(user);
    const rows = await committeeReportRepository.getPendingCommitteeApprovals(committeeType);
    const out = [];
    for (const r of rows) {
      const reportData = typeof r.report_data === "string" ? JSON.parse(r.report_data || "{}") : r.report_data || {};
      const state = await this.buildPanelState({ id: r.id, committee_type: r.committee_type });
      const mine = state.members.find((m) => Number(m.userId) === Number(user.id));
      out.push({
        approvalId: r.id,
        reportId: r.committee_report_id,
        committeeType: r.committee_type,
        status: r.status,
        jobNumber: r.job_number,
        procurementMethod: r.procurement_method,
        totalAmountJob: reportData.totalAmountJob,
        itemCount: (reportData.items || []).length,
        generatedAt: r.generated_at,
        scheduleId: r.tec_schedule_id,
        myDecision: mine?.decision || null,
        progress: { assigned: state.assigned, submitted: state.submitted },
        conflict: state.conflict,
      });
    }
    return out;
  },

  async getCommitteeHistory(user) {
    if (!hasPerm(user, "VIEW_COMMITTEE_HISTORY")) {
      throw new ApiError(403, "You don't have permission to view committee history");
    }
    const committeeType = await this.resolveMyCommitteeType(user);
    const rows = await committeeReportRepository.getDecidedCommitteeApprovals(committeeType);
    const out = [];
    for (const r of rows) {
      const reportData = typeof r.report_data === "string" ? JSON.parse(r.report_data || "{}") : r.report_data || {};
      const decisions = await committeeReportRepository.getMemberDecisions(r.id);
      const mine = decisions.find((d) => Number(d.user_id) === Number(user.id));
      out.push({
        approvalId: r.id,
        reportId: r.committee_report_id,
        committeeType: r.committee_type,
        status: r.status,
        decision: r.decision,
        decidedAt: r.decided_at,
        jobNumber: r.job_number,
        procurementMethod: r.procurement_method,
        totalAmountJob: reportData.totalAmountJob,
        itemCount: (reportData.items || []).length,
        generatedAt: r.generated_at,
        scheduleId: r.tec_schedule_id,
        myDecision: mine?.decision || null,
        mySubmittedAt: mine?.decided_at || null,
        memberCount: decisions.length,
      });
    }
    return out;
  },

  async getCommitteeApprovalDetail(user, approvalId) {
    const approval = await committeeReportRepository.getCommitteeApprovalById(approvalId);
    if (!approval) {
      throw new ApiError(404, "Committee approval not found");
    }
    const reportData = typeof approval.report_data === "string"
      ? JSON.parse(approval.report_data)
      : approval.report_data;

    const state = await this.buildPanelState(approval);
    const mine = state.members.find((m) => Number(m.userId) === Number(user.id));
    const routing = await committeeReportRepository.getJobRouting(approval.job_id);

    return {
      approvalId: approval.id,
      reportId: approval.report_id,
      committeeType: approval.committee_type,
      status: approval.status,
      decision: approval.decision,
      decisionNotes: approval.decision_notes,
      decidedAt: approval.decided_at,
      jobNumber: approval.job_number,
      procurementMethod: approval.procurement_method,
      scheduleId: approval.tec_schedule_id,
      generatedAt: approval.generated_at,
      reportData,
      jobItems: approval.job_id ? await committeeReportRepository.getItemsByJob(approval.job_id) : [],
      panel: state.members,
      progress: { assigned: state.assigned, submitted: state.submitted, allSubmitted: state.allSubmitted },
      conflict: state.conflict,
      onPanel: !!mine,
      myDecision: mine?.decision || null,
      myNotes: mine?.notes || null,
      mySubmittedAt: mine?.decidedAt || null,
      canDecide: !!mine && approval.status === "PENDING",
      assignedAssistant: routing?.assigned_clerk_name || null,
    };
  },

  async submitCommitteeDecision(user, approvalId, decision, notes) {
    if (!hasPerm(user, "COMMITTEE_ACCESS")) {
      throw new ApiError(403, "Only committee members can submit decisions");
    }
    if (!DECISION_OPTIONS.includes(decision)) {
      throw new ApiError(400, "Invalid decision");
    }
    if (decision !== "APPROVED" && !String(notes || "").trim()) {
      throw new ApiError(400, "Explain this decision in the notes so Supply Branch knows what to change");
    }

    const approval = await committeeReportRepository.getCommitteeApprovalById(approvalId);
    if (!approval) {
      throw new ApiError(404, "Committee approval not found");
    }
    if (approval.status !== "PENDING") {
      throw new ApiError(400, "This report is already closed and cannot be changed");
    }

    const panel = await this.getCommitteePanel(approval.committee_type);
    if (!panel.some((m) => Number(m.userId) === Number(user.id))) {
      throw new ApiError(403, `This report belongs to the ${approval.committee_type} Committee`);
    }

    await committeeReportRepository.upsertMemberDecision(approval.id, user.id, decision, notes);

    const outcome = await this.finalizeIfReady(approval, user);
    const state = await this.buildPanelState(approval);

    return {
      approvalId: approval.id,
      myDecision: decision,
      status: outcome?.status || "PENDING",
      finalized: !!outcome,
      progress: { assigned: state.assigned, submitted: state.submitted },
      conflict: !outcome && state.conflict,
    };
  },

  async finalizeIfReady(approval, actingUser) {
    const state = await this.buildPanelState(approval);
    const voted = state.members.filter((m) => m.decision);

    const rejected = voted.find((m) => m.decision === "REJECTED");
    let finalStatus = null;
    if (rejected) {
      finalStatus = "REJECTED";
    } else if (state.allSubmitted && state.agreed) {
      finalStatus = voted[0].decision;
    }

    if (!finalStatus) {
      if (state.conflict) {
        await notificationService.notifyUsers(
          state.members.map((m) => m.userId),
          {
            eventType: "COMMITTEE_DECISIONS_DIFFER",
            entityId: approval.job_id,
            subject: `Committee decisions differ — ${approval.job_number}`,
            message: `Every ${approval.committee_type} Committee member has decided on job ${approval.job_number}, but the decisions are not the same. Open the report, compare the members' decisions and revise yours so the committee agrees.`,
          }
        );
      }
      return null;
    }

    const notesFrom = rejected ? [rejected] : voted;
    const combinedNotes = notesFrom
      .filter((m) => m.notes)
      .map((m) => `${m.name}: ${m.notes}`)
      .join(" | ") || null;

    const updated = await committeeReportRepository.finalizeCommitteeApproval(
      approval.id,
      finalStatus,
      combinedNotes,
      actingUser.id
    );

    if (finalStatus === "APPROVED") {
      await this.routeApproved(approval, combinedNotes);
    } else {
      await this.routeBackToSupplyBranch(approval, finalStatus, combinedNotes, actingUser);
    }

    return { status: finalStatus, notes: combinedNotes, approval: updated };
  },

  async routeApproved(approval, notes) {
    await committeeReportRepository.updateJobStatusToCommitteeApproved(approval.job_id);
    const routing = await committeeReportRepository.getJobRouting(approval.job_id);

    const supplyUsers = await userRepository.findByPermission("MANAGE_PURCHASE_ORDERS", "active").catch(() => []);
    const notifyIds = [
      ...(routing?.assigned_clerk_id ? [routing.assigned_clerk_id] : []),
      ...supplyUsers.map((u) => u.id),
    ];
    if (notifyIds.length > 0) {
      await notificationService.notifyUsers([...new Set(notifyIds)], {
        eventType: "COMMITTEE_APPROVED_PURCHASE_ORDER",
        entityId: approval.job_id,
        subject: `Committee approved — Purchase Order required (${approval.job_number})`,
        message: `Every ${approval.committee_type} Committee member approved job ${approval.job_number}. Generate the Purchase Orders and continue with delivery.`,
      });
    }

    const { rows: requesterRows } = await db.query(
      `SELECT DISTINCT pr.requester_id
       FROM jobs j
       JOIN job_items ji ON ji.job_id = j.id
       JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
       WHERE j.id = $1`,
      [approval.job_id]
    );
    const requesterIds = requesterRows.map((r) => r.requester_id).filter(Boolean);
    if (requesterIds.length > 0) {
      await notificationService.notifyUsers(requesterIds, {
        eventType: "COMMITTEE_APPROVED",
        entityId: approval.job_id,
        subject: `Your procurement request has been approved — ${approval.job_number}`,
        message: `The ${approval.committee_type} Committee approved job ${approval.job_number}. The Supply Branch will now raise the Purchase Order.`,
      });
    }
  },

  async routeBackToSupplyBranch(approval, status, notes, actingUser) {
    const label = DECISION_LABEL[status] || status;
    const reason = notes || "No reason recorded";

    await committeeReportRepository.returnScheduleToSupplyBranch(
      approval.tec_schedule_id,
      `${approval.committee_type} Committee — ${label}. ${reason}`,
      actingUser.id
    );

    const routing = await committeeReportRepository.getJobRouting(approval.job_id);
    const supplyUsers = await userRepository.findByPermission("MANAGE_TEC_BOARD", "active").catch(() => []);
    const notifyIds = [
      ...(routing?.assigned_clerk_id ? [routing.assigned_clerk_id] : []),
      ...supplyUsers.map((u) => u.id),
    ];

    if (notifyIds.length > 0) {
      await notificationService.notifyUsers([...new Set(notifyIds)], {
        eventType: "COMMITTEE_RETURNED",
        entityId: approval.job_id,
        subject: `${approval.committee_type} Committee — ${label} (${approval.job_number})`,
        message: `The ${approval.committee_type} Committee returned job ${approval.job_number}: ${label}. ${reason} Update the schedule and send it to the TEC Board again.`,
      });
    }
  },
  async getCommitteeApprovedForPO(user) {
  if (!canManagePurchaseOrders(user)) {
    throw new ApiError(403, "You don't have permission to access this");
  }
  const clerkScope = canViewAllPurchaseOrders(user) ? null : user.id;
  const rows = await committeeReportRepository.getCommitteeApprovedJobs(clerkScope);
  const states = new Map(
    (await voucherRepository.jobPaymentStates(rows.map((r) => Number(r.id)))).map((x) => [Number(x.job_id), x])
  );
  const stageOf = (r) => {
    if (r.status !== "PO_GENERATED") return "AWAITING_PO";
    const st = states.get(Number(r.id));
    if (!st || st.po_count === 0) return "DELIVERY";
    if (st.unbilled_receipts > 0) return "VOUCHER";
    if (st.paid === st.po_count) return "COMPLETED";
    return "DELIVERY";
  };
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
      stage: stageOf(r),
      completedAt: stageOf(r) === "COMPLETED" ? states.get(Number(r.id))?.last_voucher_at || null : null,
      voucherCount: states.get(Number(r.id))?.vouchers || 0,
    };
  });
},
async generatePurchaseOrders(user, jobId, { deliveryLocation, requestingOffice, requestingOfficeTitle, universityCampus, contactPhone, supplyDays, deliveryDeadline, paymentTerms, notes }) {
  if (!canManagePurchaseOrders(user)) {
    throw new ApiError(403, "You don't have permission to generate purchase orders");
  }

  const clerkScope = canViewAllPurchaseOrders(user) ? null : user.id;
  const rows = await committeeReportRepository.getCommitteeApprovedJobs(clerkScope);
  const job = rows.find((r) => String(r.id) === String(jobId));
  if (!job) {
    throw new ApiError(404, "Job not found or not approved");
  }

  const existing = await committeeReportRepository.getPurchaseOrdersByJob(job.id);
  if (existing.length > 0) {
    throw new ApiError(409, "Purchase Orders have already been generated for this job");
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

    // The VAT rate comes from the supplier's own quotation, not a fixed 18%.
    // A supplier who is not VAT registered must not have VAT added to their order.
    const vatRates = supplierItems
      .map((s) => (s.vatReceived ? parseFloat(s.vatPercentage || 0) : 0))
      .filter((v) => Number.isFinite(v));
    const vatPercentage = vatRates.length > 0 ? Math.max(...vatRates) : 0;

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
      requestingOfficeTitle,
      universityCampus,
      contactPhone,
      supplyDays,
      vatPercentage,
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
  await budgetService.recordJobPurchaseOrders(job.id);

  const supplyUsers = await userRepository.findByPermissions(["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"]);
  const clerkUsers = await userRepository.findByPermissions(["MANAGE_DELIVERY"]);
  const notifyIds = [...new Set([
    ...supplyUsers.map((u) => u.id),
    ...clerkUsers.map((u) => u.id),
  ])];
  if (notifyIds.length > 0) {
    await notificationService.notifyUsers(notifyIds, {
      eventType: "PURCHASE_ORDER_GENERATED",
      entityId: job.id,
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