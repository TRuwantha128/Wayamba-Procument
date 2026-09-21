import fs from "fs";
import { requestRepository } from "../repositories/requestRepository.js";
import { urgentProcurementRepository as repo } from "../repositories/urgentProcurementRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { notificationService } from "./notificationService.js";
import { ApiError } from "../utils/apiError.js";
import { REQUEST_STATUS } from "../utils/constants.js";
import { assertCanViewRequest } from "./requestAccess.js";
import { budgetService } from "./budgetService.js";

const SUPPLY_PERMS = ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"];

const perms = (user) => (user.permissions || []).map((p) => p.toUpperCase());
const isSupplyBranch = (user) => perms(user).some((p) => SUPPLY_PERMS.includes(p));
const isRequester = (user, request) => Number(request.requester_id) === Number(user.id);

const clean = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const money = (v) => {
  const s = clean(v);
  if (s === null) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) throw new ApiError(400, "Amounts must be valid positive numbers");
  return n;
};

const discardUploads = (files = []) => {
  files.forEach((f) => {
    try { fs.unlinkSync(f.path); } catch { /* already gone */ }
  });
};

async function loadUrgentRequest(requestId) {
  const request = await requestRepository.findById(requestId);
  if (!request) throw new ApiError(404, "Request not found");
  if (request.procurement_method !== "URGENT_SQ") {
    throw new ApiError(400, "This request is not on the urgent track");
  }
  return request;
}

async function supplyBranchUserIds() {
  const lists = await Promise.all(SUPPLY_PERMS.map((p) => userRepository.findByPermission(p)));
  return [...new Set(lists.flat().map((u) => u.id))];
}

function assertRequesterCanEdit(user, request) {
  if (!isRequester(user, request)) {
    throw new ApiError(403, "Only the requester can update the supplier and delivery details");
  }
  if (request.status !== REQUEST_STATUS.APPROVED) {
    throw new ApiError(400, "These details can only be changed before the request is sent to Supply Branch");
  }
}

function assertSupplyBranch(user) {
  if (!isSupplyBranch(user)) throw new ApiError(403, "Only Supply Branch can do this");
}

export const urgentProcurementService = {
  async get(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    await assertCanViewRequest(user, request);
    const record = await repo.findByRequestId(requestId);
    const files = await repo.listFiles(requestId);
    return {
      record,
      files,
      permissions: {
        requester_can_edit: isRequester(user, request) && request.status === REQUEST_STATUS.APPROVED,
        supply_branch: isSupplyBranch(user),
      },
    };
  },

  async saveQuotation(user, requestId, body, files = []) {
    try {
      const request = await loadUrgentRequest(requestId);
      assertRequesterCanEdit(user, request);

      const supplierName = clean(body.supplier_name);
      const amount = money(body.quotation_amount);
      if (!supplierName) throw new ApiError(400, "Supplier name is required");
      if (amount === null) throw new ApiError(400, "Quotation amount is required");

      const existingFiles = await repo.listFiles(requestId);
      if (!files.length && !existingFiles.some((f) => f.kind === "QUOTATION")) {
        throw new ApiError(400, "Attach the supplier's quotation");
      }

      await repo.upsert(requestId, {
        supplier_name: supplierName,
        supplier_phone: clean(body.supplier_phone),
        supplier_email: clean(body.supplier_email),
        supplier_address: clean(body.supplier_address),
        quotation_ref: clean(body.quotation_ref),
        quotation_date: clean(body.quotation_date),
        quotation_amount: amount,
        quotation_recorded_at: new Date(),
      });
      if (files.length) await repo.addFiles(requestId, "QUOTATION", files, user.id);
      return this.get(user, requestId);
    } catch (err) {
      discardUploads(files);
      throw err;
    }
  },

  async saveDelivery(user, requestId, body, files = []) {
    try {
      const request = await loadUrgentRequest(requestId);
      assertRequesterCanEdit(user, request);

      const record = await repo.findByRequestId(requestId);
      if (!record?.quotation_recorded_at) {
        throw new ApiError(400, "Record the supplier quotation first");
      }
      const deliveredOn = clean(body.delivered_on);
      if (!deliveredOn) throw new ApiError(400, "Delivery date is required");

      await repo.upsert(requestId, {
        delivered_on: deliveredOn,
        delivery_note_ref: clean(body.delivery_note_ref),
        delivery_remarks: clean(body.delivery_remarks),
        delivery_recorded_at: new Date(),
      });
      if (files.length) await repo.addFiles(requestId, "DELIVERY", files, user.id);
      return this.get(user, requestId);
    } catch (err) {
      discardUploads(files);
      throw err;
    }
  },

  async submit(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    assertRequesterCanEdit(user, request);

    const record = await repo.findByRequestId(requestId);
    if (!record?.quotation_recorded_at) throw new ApiError(400, "Record the supplier quotation first");
    if (!record?.delivery_recorded_at) throw new ApiError(400, "Record the delivery first");

    await repo.upsert(requestId, {
      submitted_at: new Date(),
      submitted_by: user.id,
      return_reason: null,
      returned_at: null,
      returned_by: null,
    });
    await repo.setRequestStatus(requestId, REQUEST_STATUS.URGENT_SUBMITTED);

    await notificationService.notifyUsers(await supplyBranchUserIds(), {
      eventType: "URGENT_SUBMITTED",
      entityId: request.id,
      subject: `Urgent request ready for PO (${request.request_id})`,
      message: `${request.request_id} has been delivered by ${record.supplier_name} and needs a purchase order.`,
    });
    return this.get(user, requestId);
  },

  async returnToRequester(user, requestId, body) {
    assertSupplyBranch(user);
    const request = await loadUrgentRequest(requestId);
    if (request.status !== REQUEST_STATUS.URGENT_SUBMITTED) {
      throw new ApiError(400, "Only requests waiting for a PO can be returned");
    }
    const reason = clean(body.reason);
    if (!reason) throw new ApiError(400, "Say what the requester needs to fix");

    await repo.upsert(requestId, {
      return_reason: reason,
      returned_at: new Date(),
      returned_by: user.id,
      submitted_at: null,
      submitted_by: null,
    });
    await repo.setRequestStatus(requestId, REQUEST_STATUS.APPROVED);

    await notificationService.notifyUsers([request.requester_id], {
      eventType: "URGENT_RETURNED",
      entityId: request.id,
      subject: `Urgent request returned (${request.request_id})`,
      message: `Supply Branch returned ${request.request_id}: ${reason}`,
    });
    return this.get(user, requestId);
  },

  async generatePo(user, requestId, body, files = []) {
    try {
      assertSupplyBranch(user);
      const request = await loadUrgentRequest(requestId);
      if (request.status !== REQUEST_STATUS.URGENT_SUBMITTED) {
        throw new ApiError(400, "This request is not waiting for a purchase order");
      }
      const poNumber = clean(body.po_number);
      if (!poNumber) throw new ApiError(400, "PO number is required");

      await repo.upsert(requestId, {
        po_number: poNumber,
        po_date: clean(body.po_date) || new Date().toISOString().slice(0, 10),
        po_amount: money(body.po_amount),
        po_notes: clean(body.po_notes),
        po_generated_at: new Date(),
        po_generated_by: user.id,
      });
      if (files.length) await repo.addFiles(requestId, "PO", files, user.id);
      await repo.setRequestStatus(requestId, REQUEST_STATUS.URGENT_PO_GENERATED);
      await budgetService.recordUrgentPurchaseOrder(request.id, money(body.po_amount));

      await notificationService.notifyUsers([request.requester_id], {
        eventType: "URGENT_PO_GENERATED",
        entityId: request.id,
        subject: `Purchase order generated (${request.request_id})`,
        message: `Supply Branch generated PO ${poNumber} for ${request.request_id}.`,
      });
      return this.get(user, requestId);
    } catch (err) {
      discardUploads(files);
      throw err;
    }
  },

  async complete(user, requestId) {
    assertSupplyBranch(user);
    const request = await loadUrgentRequest(requestId);
    if (request.status !== REQUEST_STATUS.URGENT_PO_GENERATED) {
      throw new ApiError(400, "Generate the purchase order before closing the request");
    }
    await repo.upsert(requestId, { completed_at: new Date(), completed_by: user.id });
    await repo.setRequestStatus(requestId, REQUEST_STATUS.COMPLETED);

    await notificationService.notifyUsers([request.requester_id], {
      eventType: "URGENT_COMPLETED",
      entityId: request.id,
      subject: `Urgent request completed (${request.request_id})`,
      message: `${request.request_id} has been closed by Supply Branch.`,
    });
    return this.get(user, requestId);
  },

  async queue(user) {
    assertSupplyBranch(user);
    return repo.listQueue();
  },

  async fileForDownload(user, fileId) {
    const file = await repo.findFile(fileId);
    if (!file) throw new ApiError(404, "File not found");
    const request = await requestRepository.findById(file.purchase_request_id);
    await assertCanViewRequest(user, request);
    return file;
  },

  async removeFile(user, fileId) {
    const file = await repo.findFile(fileId);
    if (!file) throw new ApiError(404, "File not found");
    const request = await loadUrgentRequest(file.purchase_request_id);
    const ownUpload = Number(file.uploaded_by) === Number(user.id);
    const editable =
      (file.kind !== "PO" && request.status === REQUEST_STATUS.APPROVED) ||
      (file.kind === "PO" && request.status === REQUEST_STATUS.URGENT_PO_GENERATED);
    if (!ownUpload || !editable) throw new ApiError(403, "This file can no longer be removed");
    await repo.deleteFile(fileId, user.id);
    return { id: fileId };
  },
};
