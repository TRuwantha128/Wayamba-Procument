import { deliveryRepository } from "../repositories/deliveryRepository.js";
import { notificationService } from "./notificationService.js";
import { userRepository } from "../repositories/userRepository.js";
import { ApiError } from "../utils/apiError.js";
import { voucherRepository } from "../repositories/voucherRepository.js";
import { amountInWords } from "../utils/amountInWords.js";
const hasPerm = (user, p) => (user.permissions || []).map((x) => x.toUpperCase()).includes(p);
const isSupplyBranch = (user) =>
  hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS");
const isSubjectClerk = (user) => hasPerm(user, "MANAGE_DELIVERY");
const isFinance = (user) => hasPerm(user, "VIEW_REPORTS");
const parseJson = (v) => {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") return v;
  try { return JSON.parse(v || "[]"); } catch { return []; }
};

const vatRateOf = (po) =>
  po.vat_percentage === null || po.vat_percentage === undefined ? 18 : parseFloat(po.vat_percentage);

const round2 = (n) => Math.round(n * 100) / 100;

const isBilled = (r) => !!(r.voucher_id && r.billed_type);

const isLegacyReceived = (po, receipts) =>
  po.status === "ACCEPTED" && !po.short_closed && receipts.length === 0;

async function buildPoView(po, db) {
  const poItems = parseJson(po.items);
  const owners = await deliveryRepository.getRequestOwnersForItems(
    poItems.map((i) => Number(i.requestItemId)).filter(Boolean)
  );
  const ownerOf = new Map(owners.map((o) => [Number(o.request_item_id), o]));
  const receipts = await deliveryRepository.getReceiptsByPo(po.id, db);
  const lines = await deliveryRepository.getLinesByPo(po.id, db);
  const legacy = isLegacyReceived(po, receipts);
  const legacyUnpaid = legacy && (await deliveryRepository.countTypedVouchers(po.id, db)) === 0;

  const items = poItems.map((it, index) => {
    const owner = ownerOf.get(Number(it.requestItemId)) || {};
    let accepted = 0;
    let rejected = 0;
    for (const r of receipts) {
      for (const ri of parseJson(r.items)) {
        if (Number(ri.index) === index) {
          accepted += Number(ri.accepted || 0);
          rejected += Number(ri.rejected || 0);
        }
      }
    }
    const ordered = Number(it.quantity || 0);
    if (legacy) accepted = ordered;
    return {
      index,
      requestItemId: it.requestItemId || null,
      purchaseRequestId: owner.purchase_request_id || it.itemId || null,
      requestNo: owner.request_id || null,
      department: owner.department || null,
      requesterId: owner.requester_id || null,
      requesterName: owner.requester_name || null,
      requesterEmail: owner.requester_email || null,
      itemName: it.itemName || it.item_name || "Item",
      unitPrice: Number(it.unitPrice || 0),
      ordered,
      accepted,
      rejected,
      outstanding: Math.max(ordered - accepted, 0),
    };
  });

  const groups = new Map();
  for (const it of items) {
    if (!it.requesterId) continue;
    const key = Number(it.requesterId);
    if (!groups.has(key)) {
      const line = lines.find((l) => Number(l.requester_id) === key);
      groups.set(key, {
        requesterId: key,
        requesterName: it.requesterName,
        requesterEmail: it.requesterEmail,
        department: it.department,
        lineStatus: line ? line.status : null,
        sentCount: line ? line.sent_count : 0,
        lastSentAt: line ? line.last_sent_at : null,
        items: [],
      });
    }
    groups.get(key).items.push(it);
  }

  const vat = vatRateOf(po);
  let unbilledValue = legacyUnpaid
    ? items.reduce((sum, it) => sum + it.ordered * it.unitPrice * (1 + vat / 100), 0)
    : 0;
  const receiptList = receipts.map((r) => {
    const ritems = parseJson(r.items);
    if (!isBilled(r)) {
      for (const ri of ritems) {
        const it = items[Number(ri.index)];
        if (it) unbilledValue += Number(ri.accepted || 0) * it.unitPrice * (1 + vat / 100);
      }
    }
    return {
      id: r.id,
      requesterId: r.requester_id,
      requesterName: r.requester_name,
      receivedByName: r.received_by_name,
      receiptDate: r.receipt_date,
      supplierReference: r.supplier_reference,
      remarks: r.remarks,
      noteId: r.delivery_note_id,
      noteNumber: r.note_number,
      billed: isBilled(r),
      items: ritems,
      createdAt: r.created_at,
    };
  });

  return {
    items,
    requesters: [...groups.values()],
    receipts: receiptList,
    unbilledValue: round2(unbilledValue),
    legacy,
  };
}

export const STAMP_DUTY = { threshold: 25000, fee: 25 };

const canPrepareVoucher = (user) => hasPerm(user, "MANAGE_PURCHASE_ORDERS") || isSupplyBranch(user);

const APPROVAL_LABELS = {
  MINOR: "Minor Com. Approval",
  MAJOR: "Major Com. Approval",
  REPEAT: "Repeat Order Approval",
};

export const DEFAULT_ANNEXURES = { count: "06", invoice: "06", inventory: "05", order: "04", approval: "01-03" };

async function unbilledSummary(po, db) {
  const poItems = parseJson(po.items);
  const vat = vatRateOf(po);
  const allReceipts = await deliveryRepository.getReceiptsByPo(po.id, db);
  const receipts = allReceipts.filter((r) => !isBilled(r));
  const totals = new Map();
  if (isLegacyReceived(po, allReceipts) && (await deliveryRepository.countTypedVouchers(po.id, db)) === 0) {
    poItems.forEach((it, index) => {
      totals.set(index, { itemName: it.itemName || "Item", quantity: Number(it.quantity || 0), rate: Number(it.unitPrice || 0) });
    });
  }
  for (const r of receipts) {
    for (const ri of parseJson(r.items)) {
      const qty = Number(ri.accepted || 0);
      if (qty <= 0) continue;
      const key = Number(ri.index);
      const it = poItems[key] || {};
      const cur = totals.get(key) || { itemName: ri.itemName || it.itemName || "Item", quantity: 0, rate: Number(it.unitPrice || 0) };
      cur.quantity += qty;
      totals.set(key, cur);
    }
  }
  const lineItems = [...totals.values()].map((l) => ({
    ...l,
    vatPercentage: vat,
    amount: round2(l.quantity * l.rate * (1 + vat / 100)),
  }));
  const amountWithoutVat = round2([...totals.values()].reduce((sum, l) => sum + l.quantity * l.rate, 0));
  const vatAmount = round2((amountWithoutVat * vat) / 100);
  const payable = round2(amountWithoutVat + vatAmount);
  const receiptsWithValue = receipts.filter((r) => parseJson(r.items).some((i) => Number(i.accepted || 0) > 0));
  return { receipts: receiptsWithValue, lineItems, vat, amountWithoutVat, vatAmount, payable };
}

export const stampFor = (payable) => (payable > STAMP_DUTY.threshold ? STAMP_DUTY.fee : 0);

async function settleRequests(prIds) {
  if (!prIds.length) return;
  const reqItems = await deliveryRepository.getRequestItemsForRequests(prIds);
  const jobIds = [...new Set(reqItems.flatMap((i) => (i.job_ids || []).map(Number)))];
  const pos = await deliveryRepository.getPosForJobs(jobIds);
  const receiptRows = await deliveryRepository.getAllReceiptItemsForPos(pos.map((p) => p.id));

  const acceptedOf = (poId, index) => {
    let n = 0;
    for (const r of receiptRows) {
      if (Number(r.po_id) !== Number(poId)) continue;
      for (const ri of parseJson(r.items)) if (Number(ri.index) === index) n += Number(ri.accepted || 0);
    }
    return n;
  };

  const itemDone = (ri) => {
    const jobs = (ri.job_ids || []).map(Number);
    if (jobs.length === 0) return false;
    const jobPos = pos.filter((p) => jobs.includes(Number(p.job_id)));
    if (jobPos.length === 0) return false;
    const holding = [];
    for (const p of jobPos) {
      parseJson(p.items).forEach((it, index) => {
        if (Number(it.requestItemId) === Number(ri.id)) holding.push({ p, it, index });
      });
    }
    if (holding.length === 0) return jobPos.every((p) => p.status === "ACCEPTED");
    return holding.every(({ p, it, index }) =>
      p.status === "ACCEPTED" || acceptedOf(p.id, index) >= Number(it.quantity || 0)
    );
  };

  const byRequest = new Map();
  for (const ri of reqItems) {
    const key = Number(ri.purchase_request_id);
    if (!byRequest.has(key)) byRequest.set(key, []);
    byRequest.get(key).push(ri);
  }
  const finished = [...byRequest.entries()]
    .filter(([, list]) => list.every(itemDone))
    .map(([id]) => id);

  const completed = await deliveryRepository.markRequestsCompleted(finished);
  for (const r of completed) {
    await notificationService.notifyUsers([r.requester_id], {
      eventType: "REQUEST_COMPLETED",
      entityId: r.id,
      subject: `Request completed (${r.request_id})`,
      message: `Every item in ${r.request_id} has been received. The request is now completed.`,
    });
  }
}

export const deliveryService = {
  async sendDeliveryLink(user, poId, requesterId = null) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user)) {
      throw new ApiError(403, "Access denied");
    }

    const po = await deliveryRepository.getPurchaseOrderById(poId);
    if (!po) throw new ApiError(404, "Purchase order not found");
    if (po.status === "ACCEPTED") {
      throw new ApiError(400, "This order is already fully received or closed");
    }

    const view = await buildPoView(po);
    let groups = view.requesters;
    if (requesterId) groups = groups.filter((g) => Number(g.requesterId) === Number(requesterId));
    groups = groups.filter((g) => !["COMPLETE", "CLOSED"].includes(g.lineStatus));
    if (groups.length === 0) {
      throw new ApiError(400, "No requester on this order is waiting for a delivery link");
    }

    await deliveryRepository.ensureConfirmation(po.id, po.job_id);

    const sentTo = [];
    for (const g of groups) {
      await deliveryRepository.upsertLine(po.id, po.job_id, g.requesterId);
      const itemCount = g.items.length;
      const requestNos = [...new Set(g.items.map((i) => i.requestNo).filter(Boolean))].join(", ");
      await notificationService.notifyUsers([g.requesterId], {
        eventType: "DELIVERY_CONFIRMATION_REQUESTED",
        entityId: po.id,
        subject: `Delivery to confirm — ${po.po_number}`,
        message: `${po.supplier_name} will deliver ${itemCount} item${itemCount !== 1 ? "s" : ""} for ${requestNos || "your request"}. When the goods arrive, open Deliveries and record what you received.`,
      });
      sentTo.push({ name: g.requesterName, email: g.requesterEmail });
    }

    return {
      poNumber: po.po_number,
      jobNumber: po.job_number,
      requestersSentTo: sentTo,
    };
  },

  async getDeliveryConfirmationByToken(token, requesterId) {
    const confirmation = await deliveryRepository.getConfirmationByToken(token);
    if (!confirmation) throw new ApiError(404, "Invalid or expired delivery link");

    let items;

    if (requesterId) {
      const requesterItems = await deliveryRepository.getItemsByRequesterAndJob(
        confirmation.job_id,
        requesterId
      );
      items = requesterItems.map((i) => ({
        itemName: i.item_name,
        quantity: i.quantity,
        itemDescription: i.item_description || null,
        requestId: i.request_id,
        department: i.department,
      }));
    } else {
      const poItems =
        typeof confirmation.po_items === "string"
          ? JSON.parse(confirmation.po_items)
          : confirmation.po_items || [];
      items = poItems;
    }

    return {
      token: confirmation.token,
      tokenUsed: confirmation.token_used,
      status: confirmation.status,
      poNumber: confirmation.po_number,
      jobNumber: confirmation.job_number,
      supplierName: confirmation.supplier_name,
      deliveryLocation: confirmation.delivery_location,
      requestingOffice: confirmation.requesting_office,
      deliveryDeadline: confirmation.delivery_deadline,
      totalAmount: confirmation.total_amount,
      items,
    };
  },

  async submitDeliveryConfirmation() {
    throw new ApiError(410, "This link has been replaced. Please open Deliveries inside the system to record what you received.");
  },

  async getMyDeliveries(user) {
    const lines = await deliveryRepository.getLinesByRequester(user.id);
    const result = [];
    for (const line of lines) {
      const po = await deliveryRepository.getPurchaseOrderById(line.po_id);
      const view = await buildPoView(po);
      const mine = view.requesters.find((g) => Number(g.requesterId) === Number(user.id));
      const receipts = view.receipts.filter((r) => Number(r.requesterId) === Number(user.id));
      result.push({
        token: line.token,
        status: line.status,
        poNumber: line.po_number,
        jobNumber: line.job_number,
        supplierName: line.supplier_name,
        deliveryLocation: line.delivery_location,
        deliveryDeadline: line.delivery_deadline,
        shortClosed: !!line.short_closed,
        shortCloseReason: line.short_close_reason || null,
        sentAt: line.last_sent_at,
        items: mine ? mine.items : [],
        receipts,
      });
    }
    return result;
  },

  async countMyOpenDeliveries(user) {
    return deliveryRepository.countOpenLinesForRequester(user.id);
  },

  async recordReceipt(user, token, payload = {}) {
    const receiptDate = payload.receiptDate;
    if (!receiptDate) throw new ApiError(400, "Enter the date the goods arrived");
    if (new Date(receiptDate) > new Date()) throw new ApiError(400, "The received date cannot be in the future");
    const entries = Array.isArray(payload.items) ? payload.items : [];

    const outcome = await deliveryRepository.withTransaction(async (db) => {
      const line = await deliveryRepository.getLineByToken(token, db, true);
      if (!line) throw new ApiError(404, "Delivery not found");
      if (Number(line.requester_id) !== Number(user.id)) {
        throw new ApiError(403, "This delivery belongs to another requester");
      }
      if (["COMPLETE", "CLOSED"].includes(line.status)) {
        throw new ApiError(400, "This delivery is already complete");
      }

      const po = await deliveryRepository.getPurchaseOrderById(line.po_id);
      if (po.status === "ACCEPTED") throw new ApiError(400, "This order is already closed");

      const view = await buildPoView(po, db);
      const mine = view.requesters.find((g) => Number(g.requesterId) === Number(user.id));
      if (!mine) throw new ApiError(400, "No items on this order belong to you");

      const receiptItems = [];
      for (const item of mine.items) {
        const entry = entries.find((e) => Number(e.index) === Number(item.index));
        if (!entry) continue;
        const accepted = Number(entry.accepted || 0);
        const rejected = Number(entry.rejected || 0);
        if (!Number.isFinite(accepted) || !Number.isFinite(rejected) || accepted < 0 || rejected < 0) {
          throw new ApiError(400, `Quantities for ${item.itemName} must be zero or more`);
        }
        if (accepted === 0 && rejected === 0) continue;
        if (accepted > item.outstanding) {
          throw new ApiError(400, `${item.itemName}: only ${item.outstanding} still to be received, you entered ${accepted}`);
        }
        const rejectReason = String(entry.rejectReason || "").trim();
        if (rejected > 0 && !rejectReason) {
          throw new ApiError(400, `${item.itemName}: give a reason for the rejected quantity`);
        }
        receiptItems.push({
          index: item.index,
          requestItemId: item.requestItemId,
          requestNo: item.requestNo,
          itemName: item.itemName,
          ordered: item.ordered,
          received: accepted + rejected,
          accepted,
          rejected,
          rejectReason: rejected > 0 ? rejectReason : null,
        });
      }
      if (receiptItems.length === 0) {
        throw new ApiError(400, "Enter the quantity received for at least one item");
      }

      const receivedByName = String(payload.receivedByName || user.full_name || user.fullName || user.email || "").trim();
      const receipt = await deliveryRepository.insertReceipt({
        lineId: line.id,
        poId: po.id,
        jobId: po.job_id,
        requesterId: user.id,
        receiptDate,
        receivedByName,
        supplierReference: String(payload.supplierReference || "").trim(),
        remarks: String(payload.remarks || "").trim(),
        items: receiptItems,
      }, db);

      const confirmation = await deliveryRepository.ensureConfirmation(po.id, po.job_id, db);
      const note = await deliveryRepository.insertDeliveryNote({
        confirmationId: confirmation.id,
        poId: po.id,
        jobId: po.job_id,
        supplierName: po.supplier_name,
        department: mine.department || po.requesting_office,
        requestingOffice: po.requesting_office,
        itemDetails: receiptItems,
        quantitiesDelivered: receiptItems.map((i) => ({
          itemName: i.itemName,
          quantityOrdered: i.ordered,
          quantityDelivered: i.received,
          quantityAccepted: i.accepted,
          quantityRejected: i.rejected,
          rejectReason: i.rejectReason,
        })),
        deliveryDate: receiptDate,
        confirmedBy: receivedByName,
        remarks: [
          payload.supplierReference ? `Supplier ref: ${String(payload.supplierReference).trim()}` : "",
          String(payload.remarks || "").trim(),
        ].filter(Boolean).join(" · "),
      }, db);
      await deliveryRepository.linkReceiptNote(receipt.id, note.id, db);

      const after = await buildPoView(po, db);
      const mineAfter = after.requesters.find((g) => Number(g.requesterId) === Number(user.id));
      const lineDone = mineAfter.items.every((i) => i.outstanding <= 0);
      await deliveryRepository.setLineStatus(line.id, lineDone ? "COMPLETE" : "PARTIAL", db);

      const poDone = after.items.every((i) => i.outstanding <= 0);
      if (poDone) {
        await deliveryRepository.markPoComplete(po.id, db);
        await deliveryRepository.closeOpenLines(po.id, "COMPLETE", db);
      }

      return { po, receipt, note, poDone, lineDone, receiptItems, mine: mineAfter };
    });

    const { po, note, poDone, receiptItems } = outcome;
    const supplyUsers = await userRepository.findByPermissions(["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"]);
    const clerkUsers = await userRepository.findByPermissions(["MANAGE_DELIVERY"]);
    const staffIds = [...new Set([...supplyUsers.map((u) => u.id), ...clerkUsers.map((u) => u.id)])];
    const rejectedCount = receiptItems.reduce((s, i) => s + i.rejected, 0);
    const acceptedCount = receiptItems.reduce((s, i) => s + i.accepted, 0);

    if (staffIds.length > 0) {
      await notificationService.notifyUsers(staffIds, {
        eventType: "DELIVERY_CONFIRMED",
        entityId: po.id,
        subject: `${poDone ? "Order fully received" : "Delivery received"} — ${po.po_number}`,
        message: `${outcome.receipt.received_by_name} received ${acceptedCount} unit${acceptedCount !== 1 ? "s" : ""} from ${po.supplier_name}${rejectedCount > 0 ? ` and rejected ${rejectedCount}` : ""}. Delivery note ${note.note_number}.${poDone ? " The order is fully received and ready for the payment voucher." : ""}`,
      });
    }

    const touchedRequests = [...new Set(outcome.mine.items.map((i) => i.purchaseRequestId).filter(Boolean))];
    await settleRequests(touchedRequests);

    if (poDone) {
      const allAccepted = await deliveryRepository.allPOsAcceptedForJob(po.job_id);
      if (allAccepted && supplyUsers.length > 0) {
        await notificationService.notifyUsers(supplyUsers.map((u) => u.id), {
          eventType: "ALL_DELIVERIES_ACCEPTED",
          entityId: po.job_id,
          subject: `All deliveries accepted — Job ${po.job_number}`,
          message: `All purchase orders for Job ${po.job_number} have been received. Create the payment vouchers to finish the job.`,
        });
      }
    }

    return {
      noteNumber: note.note_number,
      deliveryNoteId: note.id,
      lineComplete: outcome.lineDone,
      orderComplete: poDone,
    };
  },

  async shortCloseOrder(user, poId, reason) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user)) {
      throw new ApiError(403, "Access denied");
    }
    const why = String(reason || "").trim();
    if (!why) throw new ApiError(400, "Give a reason for closing this order");
    const po = await deliveryRepository.getPurchaseOrderById(poId);
    if (!po) throw new ApiError(404, "Purchase order not found");
    if (po.status === "ACCEPTED") throw new ApiError(400, "This order is already complete or closed");

    const openLines = (await deliveryRepository.getLinesByPo(po.id)).filter((l) => ["PENDING", "PARTIAL"].includes(l.status));
    const view = await buildPoView(po);

    await deliveryRepository.withTransaction(async (db) => {
      await deliveryRepository.markPoShortClosed(po.id, why, user.id, db);
      await deliveryRepository.closeOpenLines(po.id, "CLOSED", db);
    });

    for (const line of openLines) {
      await notificationService.notifyUsers([line.requester_id], {
        eventType: "DELIVERY_ORDER_CLOSED",
        entityId: po.id,
        subject: `Order closed — ${po.po_number}`,
        message: `Supply Branch closed ${po.po_number} from ${po.supplier_name} before everything arrived. Reason: ${why}. Items not delivered will not come under this order.`,
      });
    }

    await settleRequests([...new Set(view.items.map((i) => i.purchaseRequestId).filter(Boolean))]);

    const after = await buildPoView(await deliveryRepository.getPurchaseOrderById(po.id));
    return { readyForVoucher: after.unbilledValue > 0 };
  },

  async getDeliveryNoteByPo(user, poId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const note = await deliveryRepository.getDeliveryNoteByPoId(poId);
    if (!note) throw new ApiError(404, "Delivery note not found");

    const itemDetails =
      typeof note.item_details === "string"
        ? JSON.parse(note.item_details)
        : note.item_details || [];

    const quantitiesDelivered =
      typeof note.quantities_delivered === "string"
        ? JSON.parse(note.quantities_delivered)
        : note.quantities_delivered || [];

    return {
      noteNumber: note.note_number,
      poNumber: note.po_number,
      jobNumber: note.job_number,
      supplierName: note.supplier_name,
      department: note.department,
      requestingOffice: note.requesting_office,
      itemDetails,
      quantitiesDelivered,
      deliveryDate: note.delivery_date,
      confirmedBy: note.confirmed_by,
      remarks: note.remarks,
      generatedAt: note.generated_at,
    };
  },

  async getPaymentVoucherByPo(user, poId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const voucher = await deliveryRepository.getPaymentVoucherByPoId(poId);
    if (!voucher) throw new ApiError(404, "Payment voucher not found");
    return voucher;
  },

  async getVoucherDraft(user, poId) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Only the Manage Assistant can prepare payment vouchers");
    const po = await deliveryRepository.getPurchaseOrderById(poId);
    if (!po) throw new ApiError(404, "Purchase order not found");
    const sum = await unbilledSummary(po);
    if (sum.payable <= 0) throw new ApiError(400, "Nothing received on this order is waiting for a voucher");

    const year = new Date().getFullYear();
    const approval = await voucherRepository.approvalForJob(po.job_id);
    const approvalType = approval?.committee_type || (approval?.procurement_method === "RO" ? "REPEAT" : null);
    const last = await voucherRepository.lastAnnexures();
    const lastAnn = last?.annexures && Object.keys(last.annexures).length ? last.annexures : null;
    const names = [...new Set(sum.lineItems.map((l) => l.itemName))];

    return {
      poId: po.id,
      poNumber: po.po_number,
      jobNumber: po.job_number,
      supplierName: po.supplier_name,
      payeeAddress: po.supplier_address || "",
      orderNo: po.po_number,
      authorityRef: po.job_number,
      approvalLabel: APPROVAL_LABELS[approvalType] || "Committee Approval",
      isPartial: po.status !== "ACCEPTED",
      financialYear: year,
      voucherDate: new Date().toISOString().slice(0, 10),
      nextNo: {
        R: await voucherRepository.nextVoucherNo("R", year),
        C: await voucherRepository.nextVoucherNo("C", year),
      },
      description: names.join(", "),
      invoiceNo: [...new Set(sum.receipts.map((r) => r.supplier_reference).filter(Boolean))].join(", "),
      deliveryNotes: sum.receipts.map((r) => r.note_number).filter(Boolean),
      lineItems: sum.lineItems,
      amountWithoutVat: sum.amountWithoutVat,
      vatPercentage: sum.vat,
      vatAmount: sum.vatAmount,
      payableAmount: sum.payable,
      stampFee: stampFor(sum.payable),
      stampRule: STAMP_DUTY,
      annexures: { ...DEFAULT_ANNEXURES, ...(lastAnn || {}) },
      ledgerFolio: "",
      objectCodes: await voucherRepository.listObjectCodes(),
    };
  },

  async nextVoucherNumber(user, type, year) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Access denied");
    if (!["R", "C"].includes(type)) throw new ApiError(400, "Voucher type must be R or C");
    return { next: await voucherRepository.nextVoucherNo(type, Number(year) || new Date().getFullYear()) };
  },

  async createVoucher(user, poId, body = {}) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Only the Manage Assistant can prepare payment vouchers");
    const type = String(body.voucherType || "").toUpperCase();
    if (!["R", "C"].includes(type)) throw new ApiError(400, "Choose the voucher type: R (Recurrent) or C (Capital)");
    const year = Number(body.financialYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new ApiError(400, "Enter a valid financial year");
    const voucherNo = String(body.voucherNo || "").trim();
    if (!voucherNo) throw new ApiError(400, "Enter the voucher number");
    const objectCode = String(body.objectCode || "").trim();
    if (!objectCode) throw new ApiError(400, "Enter or select the object code");
    const invoiceNo = String(body.invoiceNo || "").trim();
    if (!invoiceNo) throw new ApiError(400, "Enter the supplier's invoice number");
    const description = String(body.description || "").trim();
    if (!description) throw new ApiError(400, "Enter what this payment is for");
    const voucherDate = body.voucherDate || new Date().toISOString().slice(0, 10);

    const po = await deliveryRepository.getPurchaseOrderById(poId);
    if (!po) throw new ApiError(404, "Purchase order not found");

    const approval = await voucherRepository.approvalForJob(po.job_id);
    const approvalType = approval?.committee_type || (approval?.procurement_method === "RO" ? "REPEAT" : null);

    const voucher = await deliveryRepository.withTransaction(async (db) => {
      await db.query(`SELECT id FROM purchase_orders WHERE id = $1 FOR UPDATE`, [po.id]);
      if (await voucherRepository.voucherNoTaken(type, year, voucherNo, db)) {
        throw new ApiError(409, `Voucher ${type} - ${voucherNo} already exists for ${year}. Use another number.`);
      }
      const sum = await unbilledSummary(po, db);
      if (sum.payable <= 0) throw new ApiError(400, "Nothing received on this order is waiting for a voucher");

      const stampInput = body.stampFee === undefined || body.stampFee === null || body.stampFee === ""
        ? stampFor(sum.payable)
        : Number(body.stampFee);
      if (!Number.isFinite(stampInput) || stampInput < 0 || stampInput >= sum.payable) {
        throw new ApiError(400, "Stamp fee is not valid");
      }
      const notes = sum.receipts.filter((r) => r.note_number);
      const ann = body.annexures && typeof body.annexures === "object" ? body.annexures : {};
      const clean = (v) => String(v ?? "").trim().slice(0, 20);

      const saved = await voucherRepository.insertVoucher({
        jobId: po.job_id,
        poId: po.id,
        deliveryNoteId: notes.length ? notes[notes.length - 1].delivery_note_id : null,
        supplierName: po.supplier_name,
        supplierCode: po.supplier_id ? String(po.supplier_id) : null,
        deliveryNoteReference: notes.map((r) => r.note_number).join(", "),
        poNumber: po.po_number,
        jobNumber: po.job_number,
        payableAmount: sum.payable,
        department: po.requesting_office,
        voucherDate,
        lineItems: sum.lineItems,
        isPartial: po.status !== "ACCEPTED",
        raisedBy: user.id,
        voucherType: type,
        voucherNo,
        financialYear: year,
        objectCode,
        invoiceNo,
        inventoryNo: String(body.inventoryNo || "").trim(),
        ledgerFolio: String(body.ledgerFolio || "").trim(),
        description,
        orderNo: String(body.orderNo || po.po_number).trim(),
        approvalLabel: String(body.approvalLabel || APPROVAL_LABELS[approvalType] || "Committee Approval").trim(),
        authorityRef: String(body.authorityRef || po.job_number).trim(),
        payeeAddress: String(body.payeeAddress ?? po.supplier_address ?? "").trim(),
        amountWithoutVat: sum.amountWithoutVat,
        vatPercentage: sum.vat,
        vatAmount: sum.vatAmount,
        stampFee: round2(stampInput),
        netPayable: round2(sum.payable - stampInput),
        amountWords: amountInWords(sum.payable),
        annexures: {
          count: clean(ann.count), invoice: clean(ann.invoice), inventory: clean(ann.inventory),
          order: clean(ann.order), approval: clean(ann.approval),
        },
      }, db);
      await deliveryRepository.attachReceiptsToVoucher(sum.receipts.map((r) => r.id), saved.id, db);
      await voucherRepository.touchObjectCode(objectCode, type, user.id, db);
      return saved;
    });

    const states = await voucherRepository.jobPaymentStates([po.job_id]);
    const st = states[0];
    const jobDone = !!st && st.po_count > 0 && st.paid === st.po_count;
    if (jobDone) {
      const supplyUsers = await userRepository.findByPermissions(["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"]);
      await notificationService.notifyUsers(supplyUsers.map((u) => u.id), {
        eventType: "JOB_COMPLETED",
        entityId: po.job_id,
        subject: `Job completed — ${po.job_number}`,
        message: `Every purchase order for ${po.job_number} is received and paid by voucher. The job has moved to Completed.`,
      });
    }

    return {
      id: voucher.id,
      voucherNumber: `${voucher.voucher_type} - ${voucher.voucher_no}`,
      netPayable: Number(voucher.net_payable),
      jobCompleted: !!jobDone,
    };
  },

  async listObjectCodes(user) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Access denied");
    return voucherRepository.listObjectCodes();
  },

  async addObjectCode(user, body = {}) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Access denied");
    const code = String(body.code || "").trim();
    if (!code) throw new ApiError(400, "Enter the object code");
    if (code.length > 40) throw new ApiError(400, "Object code is too long");
    const type = ["R", "C"].includes(String(body.voucherType || "").toUpperCase()) ? String(body.voucherType).toUpperCase() : null;
    return voucherRepository.createObjectCode({
      code,
      description: String(body.description || "").trim() || null,
      voucherType: type,
      userId: user.id,
    });
  },

  async removeObjectCode(user, id) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Access denied");
    const ok = await voucherRepository.deleteObjectCode(id);
    if (!ok) throw new ApiError(404, "Object code not found");
    return { deleted: true };
  },

  async getPaymentVoucherById(user, voucherId) {
    if (!canPrepareVoucher(user) && !isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const voucher = await deliveryRepository.getVoucherById(voucherId);
    if (!voucher) throw new ApiError(404, "Payment voucher not found");
    return voucher;
  },

  async getDeliveryNoteById(user, noteId) {
    const note = await deliveryRepository.getDeliveryNoteById(noteId);
    if (!note) throw new ApiError(404, "Delivery note not found");
    const isOwner = note.receipt_requester_id && Number(note.receipt_requester_id) === Number(user.id);
    if (!isOwner && !isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    return {
      noteNumber: note.note_number,
      poNumber: note.po_number,
      jobNumber: note.job_number,
      supplierName: note.supplier_name,
      department: note.department,
      requestingOffice: note.requesting_office || note.po_requesting_office,
      itemDetails: parseJson(note.item_details),
      quantitiesDelivered: parseJson(note.quantities_delivered),
      deliveryDate: note.delivery_date,
      confirmedBy: note.confirmed_by,
      remarks: note.remarks,
      generatedAt: note.generated_at,
    };
  },

  async getPaymentVouchersByJob(user, jobId) {
    if (!isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    return await deliveryRepository.getPaymentVouchersByJobId(jobId);
  },

async getPOsWithDeliveryStatus(user, jobId) {
   if (!canPrepareVoucher(user) && !isSupplyBranch(user) && !isSubjectClerk(user) && !isFinance(user)) {
      throw new ApiError(403, "Access denied");
    }
    const rows = (await deliveryRepository.getPurchaseOrdersByJob(jobId))
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || Number(a.id) - Number(b.id));
    const seen = new Set();
    const result = [];
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      const view = await buildPoView(r);
      const vouchers = await deliveryRepository.getVouchersByPo(r.id);
      const ordered = view.items.reduce((s, i) => s + i.ordered, 0);
      const accepted = view.items.reduce((s, i) => s + Math.min(i.accepted, i.ordered), 0);
      const anySent = view.requesters.some((g) => g.lineStatus);
      let deliveryState = "NOT_SENT";
      if (r.short_closed) deliveryState = "CLOSED";
      else if (r.status === "ACCEPTED") deliveryState = "COMPLETE";
      else if (accepted > 0) deliveryState = "PARTIAL";
      else if (anySent) deliveryState = "AWAITING";

      result.push({
        poId: r.id,
        poNumber: r.po_number,
        supplierName: r.supplier_name,
        supplierEmail: r.supplier_email || null,
        deliveryLocation: r.delivery_location || null,
        deliveryDeadline: r.delivery_deadline || null,
        itemCount: view.items.length,
        totalAmount: r.total_amount,
        status: r.status,
        deliveryState,
        shortClosed: !!r.short_closed,
        shortCloseReason: r.short_close_reason || null,
        closedAt: r.closed_at || null,
        progress: { ordered, accepted },
        items: view.items,
        requesters: view.requesters,
        receipts: view.receipts,
        vouchers: vouchers.filter((v) => v.voucher_type).map((v) => ({
          id: v.id,
          voucherNumber: v.voucher_type ? `${v.voucher_type} - ${v.voucher_no}` : v.voucher_number,
          voucherType: v.voucher_type || null,
          financialYear: v.financial_year || null,
          objectCode: v.object_code || null,
          netPayable: v.net_payable != null ? Number(v.net_payable) : null,
          amount: Number(v.payable_amount || 0),
          isPartial: !!v.is_partial,
          date: v.voucher_date || v.created_at,
        })),
        unbilledValue: view.unbilledValue,
      });
    }
    return result;
  },
};
