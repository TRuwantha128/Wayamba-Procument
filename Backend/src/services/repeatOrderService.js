import { repeatOrderRepository as repo } from "../repositories/repeatOrderRepository.js";
import { jobRepository } from "../repositories/jobRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { notificationService } from "./notificationService.js";
import { ApiError } from "../utils/apiError.js";

export const APPROVE_REPEAT_ORDERS = "APPROVE_REPEAT_ORDERS";
const REPEAT_METHOD = "RO";

const hasPerm = (user, p) => (user?.permissions || []).map((x) => String(x).toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");
const canApprove = (user) => hasPerm(user, APPROVE_REPEAT_ORDERS);

const num = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);
const round2 = (n) => Math.round(n * 100) / 100;
const key = (s) => String(s || "").trim().toLowerCase();
const money = (n) => `Rs. ${num(n).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const isManageAssistant = async (roleKey) => {
  const roles = await adminRepository.getAllRoles();
  const found = roles.find((r) => r.role_key === roleKey && r.is_active);
  return Array.isArray(found?.permissions) && found.permissions.map((p) => p.toUpperCase()).includes("MANAGE_ASSISTANT");
};

const shapePurchase = (p) => ({
  po_id: Number(p.po_id),
  po_number: p.po_number,
  po_date: p.po_date,
  po_status: p.po_status,
  job_id: Number(p.job_id),
  job_number: p.job_number,
  supplier_id: p.supplier_id ? Number(p.supplier_id) : null,
  supplier_name: p.supplier_name,
  item_name: p.item_name,
  unit_price: num(p.unit_price),
  quantity: num(p.quantity),
  total_price: num(p.total_price),
  vat_percentage: num(p.vat_percentage),
  source_specs: p.source_specs || null,
});

const log = async (userId, action, jobId, details) => {
  try { await adminRepository.logAction(userId, action, "job", jobId, details || {}); } catch {}
};

export const repeatOrderService = {
  async candidates(user, itemIds) {
    if (!isSupplyBranch(user)) throw new ApiError(403, "Only Supply Branch can look up previous purchases");
    const ids = [...new Set((itemIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200);
    const months = await repo.windowMonths();
    const maxTotal = await repo.maxTotal();
    if (!ids.length) return { months, max_total: maxTotal, items: [] };
    const items = await repo.getItems(ids);
    const purchases = await repo.findPreviousPurchases([...new Set(items.map((i) => key(i.item_name)))], months);
    return {
      months,
      max_total: maxTotal,
      can_approve: canApprove(user),
      items: items.map((i) => ({
        request_item_id: Number(i.id),
        item_name: i.item_name,
        quantity: num(i.quantity),
        estimated_cost: num(i.estimated_cost),
        technical_specifications: i.technical_specifications,
        request_id: i.request_id,
        previous: purchases.filter((p) => p.name_key === key(i.item_name)).map(shapePurchase),
      })),
    };
  },

  async create(user, { lines, reason, clerkId }) {
    if (!isSupplyBranch(user)) throw new ApiError(403, "Only Supply Branch can create repeat orders");
    const cleanReason = String(reason || "").trim();
    if (cleanReason.length < 10) throw new ApiError(400, "Write a clear reason for the repeat order (at least 10 characters)");
    if (!Array.isArray(lines) || !lines.length) throw new ApiError(400, "Select at least one item to repeat");

    const clerk = await userRepository.findById(Number(clerkId));
    if (!clerk || !(await isManageAssistant(clerk.role))) throw new ApiError(400, "Select a manage assistant");

    const itemIds = lines.map((l) => Number(l.requestItemId));
    if (new Set(itemIds).size !== itemIds.length) throw new ApiError(400, "An item appears twice");
    const items = await repo.getItems(itemIds);
    if (items.length !== itemIds.length) throw new ApiError(404, "One or more items were not found");

    const months = await repo.windowMonths();
    const purchases = await repo.findPreviousPurchases([...new Set(items.map((i) => key(i.item_name)))], months);

    const recommended = [];
    const totals = new Map();
    const sources = [];

    for (const line of lines) {
      const item = items.find((i) => Number(i.id) === Number(line.requestItemId));
      if (item.in_job) throw new ApiError(409, `"${item.item_name}" is already in another job`);
      if (!["APPROVED", "PROCUREMENT_STARTED"].includes(item.request_status)) throw new ApiError(400, `${item.request_id} is not approved`);
      if (item.procurement_method === "URGENT_SQ") throw new ApiError(400, `${item.request_id} is on the urgent track`);

      const src = purchases.find((p) => Number(p.po_id) === Number(line.sourcePoId) && p.name_key === key(item.item_name));
      if (!src) throw new ApiError(400, `No purchase of "${item.item_name}" in PO ${line.sourcePoId} within the last ${months} months`);
      if (!src.supplier_id) throw new ApiError(400, `PO ${src.po_number} has no supplier on record`);

      const prevUnit = num(src.unit_price);
      const unitPrice = line.unitPrice === undefined || line.unitPrice === "" ? prevUnit : round2(num(line.unitPrice));
      if (!(unitPrice > 0)) throw new ApiError(400, `Enter a unit price for "${item.item_name}"`);
      const quantity = line.quantity === undefined || line.quantity === "" ? num(item.quantity) : num(line.quantity);
      if (!(quantity > 0) || !Number.isInteger(quantity)) throw new ApiError(400, `Enter a whole-number quantity for "${item.item_name}"`);

      const totalPrice = round2(unitPrice * quantity);
      recommended.push({
        supplierId: Number(src.supplier_id),
        supplierName: src.supplier_name,
        supplierEmail: src.supplier_email || "",
        itemId: Number(item.purchase_request_id),
        requestItemId: Number(item.id),
        itemName: item.item_name,
        quantity,
        unitPrice,
        totalPrice,
        vatPercentage: num(src.vat_percentage),
        vatReceived: false,
        previousUnitPrice: prevUnit,
        priceChanged: Math.abs(unitPrice - prevUnit) >= 0.005,
        sourcePoNumber: src.po_number,
        sourceJobNumber: src.job_number,
        sourcePoDate: src.po_date,
      });
      const t = totals.get(src.supplier_id) || { supplierId: Number(src.supplier_id), supplierName: src.supplier_name, total: 0 };
      t.total = round2(t.total + totalPrice);
      totals.set(src.supplier_id, t);
      sources.push({ item: item.item_name, po: src.po_number, job: src.job_number });
    }

    const supplierTotals = [...totals.values()];
    const grand = round2(supplierTotals.reduce((s, t) => s + t.total, 0));
    const limit = await repo.maxTotal();
    if (limit > 0 && grand > limit) {
      throw new ApiError(400, `This repeat order totals ${money(grand)}, above the repeat-order limit of ${money(limit)}. Use the normal procurement process.`);
    }
    const reportData = {
      isRepeatOrder: true,
      reason: cleanReason,
      windowMonths: months,
      recommendedSuppliers: recommended,
      supplierTotals,
      rejectedSuppliers: [],
      totalAmountJob: grand,
    };

    const job = await jobRepository.createBulkJob({
      items: items.map((i) => ({ requestId: Number(i.purchase_request_id), requestItemId: Number(i.id) })),
      procurementMethod: REPEAT_METHOD,
      clerkId: Number(clerkId),
    });
    await repo.setJobStatus(job.id, "REPEAT_PENDING_APPROVAL");
    await repo.create({ jobId: job.id, reason: cleanReason, reportData, windowMonths: months, requestedBy: user.id });
    await log(user.id, "REPEAT_ORDER_CREATED", job.id, { job_number: job.job_number, total: reportData.totalAmountJob, sources });

    if (canApprove(user)) {
      await this.decide(user, job.id, { decision: "APPROVED", notes: "Approved when created" });
    } else {
      const approvers = await repo.usersWithPermission(APPROVE_REPEAT_ORDERS);
      if (approvers.length) {
        await notificationService.notifyUsers(approvers, {
          eventType: "REPEAT_ORDER_APPROVAL",
          entityId: job.id,
          subject: `Repeat order needs approval (${job.job_number})`,
          message: `${user.name || "Supply Branch"} created repeat order ${job.job_number} for ${money(reportData.totalAmountJob)}. Reason: ${cleanReason}`,
        });
      }
    }

    return { job_id: Number(job.id), job_number: job.job_number, total: reportData.totalAmountJob, auto_approved: canApprove(user) };
  },

  async decide(user, jobId, { decision, notes }) {
    if (!canApprove(user)) throw new ApiError(403, "You do not have permission to approve repeat orders");
    const ro = await repo.get(jobId);
    if (!ro) throw new ApiError(404, "Repeat order not found");
    if (ro.status !== "PENDING_APPROVAL") throw new ApiError(400, "This repeat order has already been decided");
    const d = String(decision || "").toUpperCase();
    if (!["APPROVED", "REJECTED"].includes(d)) throw new ApiError(400, "Decision must be APPROVED or REJECTED");
    if (d === "REJECTED" && String(notes || "").trim().length < 5) throw new ApiError(400, "Give a reason for rejecting");

    const requesterIds = await repo.requesterIdsForJob(jobId);
    await repo.setDecision(jobId, { status: d, userId: user.id, notes: String(notes || "").trim() || null });

    if (d === "APPROVED") {
      await repo.setJobStatus(jobId, "COMMITTEE_APPROVED_PENDING_PO");
      if (ro.assigned_clerk_id) {
        await notificationService.notifyUsers([Number(ro.assigned_clerk_id)], {
          eventType: "REPEAT_ORDER_APPROVED",
          entityId: jobId,
          subject: `Repeat order approved — generate the PO (${ro.job_number})`,
          message: `Repeat order ${ro.job_number} is approved. Open Purchase Orders to generate the purchase order.`,
        });
      }
      if (requesterIds.length) {
        await notificationService.notifyUsers(requesterIds, {
          eventType: "REPEAT_ORDER_APPROVED",
          entityId: jobId,
          subject: `Your item is being re-ordered (${ro.job_number})`,
          message: `Supply Branch is repeating a recent purchase order for your item under ${ro.job_number}. Quotations and committee evaluation are not needed.`,
        });
      }
    } else {
      await repo.releaseJobItems(jobId);
      await repo.setJobStatus(jobId, "REPEAT_REJECTED");
      if (ro.requested_by && Number(ro.requested_by) !== Number(user.id)) {
        await notificationService.notifyUsers([Number(ro.requested_by)], {
          eventType: "REPEAT_ORDER_REJECTED",
          entityId: jobId,
          subject: `Repeat order rejected (${ro.job_number})`,
          message: `Repeat order ${ro.job_number} was rejected: ${notes}. The items are back in the waiting list for a normal job.`,
        });
      }
    }
    await log(user.id, d === "APPROVED" ? "REPEAT_ORDER_APPROVED" : "REPEAT_ORDER_REJECTED", Number(jobId), { job_number: ro.job_number, notes: notes || null });
    return { status: d };
  },

  async report(user, jobId) {
    if (!isSupplyBranch(user) && !canApprove(user)) throw new ApiError(403, "You cannot view repeat orders");
    const ro = await repo.get(jobId);
    if (!ro) throw new ApiError(404, "Repeat order not found");
    const data = typeof ro.report_data === "string" ? JSON.parse(ro.report_data) : ro.report_data || {};
    return { ...data, jobNumber: ro.job_number, reason: data.reason || ro.reason };
  },

  async list(user) {
    if (!isSupplyBranch(user) && !canApprove(user)) throw new ApiError(403, "You cannot view repeat orders");
    const rows = await repo.list();
    return {
      can_approve: canApprove(user),
      orders: rows.map((r) => {
        const data = typeof r.report_data === "string" ? JSON.parse(r.report_data) : r.report_data;
        return {
          job_id: Number(r.job_id),
          job_number: r.job_number,
          status: r.status,
          job_status: r.job_status,
          reason: r.reason,
          window_months: r.window_months,
          total: num(data?.totalAmountJob),
          lines: data?.recommendedSuppliers || [],
          requested_by: r.requested_by_name,
          requested_at: r.requested_at,
          approved_by: r.approved_by_name,
          approved_at: r.approved_at,
          decision_notes: r.decision_notes,
          clerk_name: r.clerk_name,
          po_count: r.po_count,
        };
      }),
    };
  },
};
