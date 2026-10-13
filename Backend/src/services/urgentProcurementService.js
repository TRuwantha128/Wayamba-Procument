import fs from "fs";
import { requestRepository } from "../repositories/requestRepository.js";
import { urgentProcurementRepository as repo } from "../repositories/urgentProcurementRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { supplierRepository } from "../repositories/supplierRepository.js";
import { voucherRepository } from "../repositories/voucherRepository.js";
import { SUPPLIER_CATEGORIES } from "./supplierService.js";
import { STAMP_DUTY, DEFAULT_ANNEXURES, stampFor } from "./deliveryService.js";
import { amountInWords } from "../utils/amountInWords.js";
import { notificationService } from "./notificationService.js";
import { ApiError } from "../utils/apiError.js";
import { REQUEST_STATUS } from "../utils/constants.js";
import { assertCanViewRequest } from "./requestAccess.js";
import { budgetService } from "./budgetService.js";

const SUPPLY_PERMS = ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"];

const perms = (user) => (user.permissions || []).map((p) => p.toUpperCase());
const isSupplyBranch = (user) => perms(user).some((p) => SUPPLY_PERMS.includes(p));
const isRequester = (user, request) => Number(request.requester_id) === Number(user.id);
const isAssignedClerk = (user, record) =>
  !!record?.assigned_clerk_id && Number(record.assigned_clerk_id) === Number(user.id);
const canProcessPo = (user, record) =>
  isAssignedClerk(user, record) || (isSupplyBranch(user) && !record?.assigned_clerk_id);

const CLERK_PERMS = ["MANAGE_ASSISTANT", "MANAGE_DELIVERY"];
async function isClerkAccount(clerk) {
  if (!clerk) return false;
  const roles = await adminRepository.getAllRoles();
  const role = roles.find((r) => r.role_key === clerk.role && r.is_active);
  const rolePerms = Array.isArray(role?.permissions) ? role.permissions.map((p) => String(p).toUpperCase()) : [];
  return CLERK_PERMS.some((p) => rolePerms.includes(p));
}

const canPrepareVoucher = (user) => perms(user).includes("MANAGE_PURCHASE_ORDERS") || isSupplyBranch(user);
const round2 = (n) => Math.round(n * 100) / 100;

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

const vatRate = (v, required = false) => {
  const s = clean(v);
  if (s === null) {
    if (required) throw new ApiError(400, "Enter the VAT rate (0 if the supplier is not VAT registered)");
    return null;
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new ApiError(400, "VAT rate must be between 0 and 100");
  return n;
};

const parseList = (v) => {
  if (Array.isArray(v)) return v;
  try {
    const parsed = JSON.parse(v || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    throw new ApiError(400, "Item prices are not in the right format");
  }
};

async function readPrices(requestId, raw, required) {
  const items = await repo.listItems(requestId);
  const given = new Map(parseList(raw).map((p) => [Number(p.request_item_id), p.unit_price]));
  return items.map((it) => {
    const id = Number(it.request_item_id);
    const value = given.has(id) ? money(given.get(id)) : it.unit_price === null ? null : Number(it.unit_price);
    if (required && !(value > 0)) throw new ApiError(400, `Enter the unit price for "${it.item_name}"`);
    return { ...it, request_item_id: id, unit_price: value };
  });
}

async function loadSupplier(supplierId) {
  const id = Number(clean(supplierId));
  if (!id) throw new ApiError(400, "Select the supplier from the Supplier Directory");
  const supplier = await supplierRepository.findById(id);
  if (!supplier) throw new ApiError(404, "Supplier not found in the directory");
  if (supplier.is_active === false) throw new ApiError(400, `${supplier.name} is deactivated in the Supplier Directory`);
  return supplier;
}

const supplierFields = (s) => ({
  supplier_id: s.id,
  supplier_name: s.name,
  supplier_phone: s.mobile_no || null,
  supplier_email: s.email || null,
  supplier_address: s.address || null,
});

function poTotals(items, vat) {
  const net = round2(items.reduce((sum, it) => sum + Number(it.unitPrice) * Number(it.quantity), 0));
  const vatAmount = round2((net * Number(vat || 0)) / 100);
  return { net, vatAmount, total: round2(net + vatAmount) };
}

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

function assertCanProcessPo(user, record) {
  if (canProcessPo(user, record)) return;
  if (record?.assigned_clerk_id && isSupplyBranch(user)) {
    throw new ApiError(403, `This request is assigned to ${record.assigned_clerk_name || "a clerk"}. Take it back first.`);
  }
  throw new ApiError(403, "Only Supply Branch or the assigned clerk can do this");
}

export const urgentProcurementService = {
  async get(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    await assertCanViewRequest(user, request);
    const record = await repo.findByRequestId(requestId);
    const files = await repo.listFiles(requestId);
    const items = await repo.listItems(requestId);
    return {
      record,
      files,
      items,
      permissions: {
        requester_can_edit: isRequester(user, request) && request.status === REQUEST_STATUS.APPROVED,
        supply_branch: isSupplyBranch(user),
        assigned_clerk: isAssignedClerk(user, record),
        can_process_po: canProcessPo(user, record),
        can_prepare_voucher: canPrepareVoucher(user),
      },
    };
  },

  async saveQuotation(user, requestId, body, files = []) {
    try {
      const request = await loadUrgentRequest(requestId);
      assertRequesterCanEdit(user, request);

      const supplier = await loadSupplier(body.supplier_id);
      const amount = money(body.quotation_amount);
      if (amount === null) throw new ApiError(400, "Quotation amount is required");
      const prices = await readPrices(requestId, body.items, false);

      const existingFiles = await repo.listFiles(requestId);
      if (!files.length && !existingFiles.some((f) => f.kind === "QUOTATION")) {
        throw new ApiError(400, "Attach the supplier's quotation");
      }

      await repo.upsert(requestId, {
        ...supplierFields(supplier),
        vat_percentage: vatRate(body.vat_percentage),
        quotation_ref: clean(body.quotation_ref),
        quotation_date: clean(body.quotation_date),
        quotation_amount: amount,
        quotation_recorded_at: new Date(),
      });
      await repo.saveItemPrices(requestId, prices, user.id);
      if (files.length) await repo.addFiles(requestId, "QUOTATION", files, user.id);
      return this.get(user, requestId);
    } catch (err) {
      discardUploads(files);
      throw err;
    }
  },

  async registerSupplier(user, requestId, body) {
    const request = await loadUrgentRequest(requestId);
    assertRequesterCanEdit(user, request);

    const name = clean(body.name);
    const email = clean(body.email);
    const category = clean(body.category);
    if (!name || !email || !category) throw new ApiError(400, "Name, email and category are required");
    if (!(await supplierRepository.findCategoryByName(category))) throw new ApiError(400, "Invalid supplier category");

    const existing = await supplierRepository.findByEmail(email);
    if (existing) {
      throw new ApiError(409, `${existing.name} is already in the Supplier Directory with this email. Select it from the list.`);
    }

    return supplierRepository.createFull({
      name,
      email,
      mobileNo: clean(body.mobile_no),
      whatsappNo: null,
      category,
      address: clean(body.address),
      notes: `Added by requester for urgent request ${request.request_id}`,
    });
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
        receipt_confirmed_at: null,
        receipt_confirmed_by: null,
      });
      if (files.length) await repo.addFiles(requestId, "DELIVERY", files, user.id);
      return this.get(user, requestId);
    } catch (err) {
      discardUploads(files);
      throw err;
    }
  },

  async confirmReceipt(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    assertRequesterCanEdit(user, request);

    const record = await repo.findByRequestId(requestId);
    if (!record?.delivery_recorded_at) throw new ApiError(400, "Record the delivery first");

    await repo.upsert(requestId, {
      receipt_confirmed_at: new Date(),
      receipt_confirmed_by: user.id,
    });
    return this.get(user, requestId);
  },

  async submit(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    assertRequesterCanEdit(user, request);

    const record = await repo.findByRequestId(requestId);
    if (!record?.quotation_recorded_at) throw new ApiError(400, "Record the supplier quotation first");
    if (!record?.supplier_id) throw new ApiError(400, "Edit the quotation and select the supplier from the Supplier Directory");
    if (!record?.delivery_recorded_at) throw new ApiError(400, "Record the delivery first");
    if (!record?.receipt_confirmed_at) throw new ApiError(400, "Confirm the goods were received first");

    await repo.upsert(requestId, {
      submitted_at: new Date(),
      submitted_by: user.id,
      return_reason: null,
      returned_at: null,
      returned_by: null,
    });
    await repo.setRequestStatus(requestId, REQUEST_STATUS.URGENT_SUBMITTED);

    const recipients = await supplyBranchUserIds();
    if (record.assigned_clerk_id) recipients.push(Number(record.assigned_clerk_id));
    await notificationService.notifyUsers([...new Set(recipients)], {
      eventType: "URGENT_SUBMITTED",
      entityId: request.id,
      subject: `Urgent request ready for PO (${request.request_id})`,
      message: `${request.request_id} has been delivered by ${record.supplier_name} and needs a purchase order.`,
    });
    return this.get(user, requestId);
  },

  async assignClerk(user, requestId, body) {
    assertSupplyBranch(user);
    const request = await loadUrgentRequest(requestId);
    if (request.status !== REQUEST_STATUS.URGENT_SUBMITTED) {
      throw new ApiError(400, "Only requests waiting for a PO can be assigned");
    }

    const clerkId = clean(body.clerk_id);
    if (!clerkId) {
      await repo.upsert(requestId, { assigned_clerk_id: null, assigned_at: null, assigned_by: null });
      return this.get(user, requestId);
    }

    const clerk = await userRepository.findById(Number(clerkId));
    if (!(await isClerkAccount(clerk))) throw new ApiError(400, "Selected user is not a clerk");

    await repo.upsert(requestId, {
      assigned_clerk_id: clerk.id,
      assigned_at: new Date(),
      assigned_by: user.id,
    });

    await notificationService.notifyUsers([clerk.id], {
      eventType: "URGENT_ASSIGNED",
      entityId: request.id,
      subject: `Urgent request assigned to you (${request.request_id})`,
      message: `Supply Branch assigned ${request.request_id} to you. Generate the purchase order and close the request.`,
    });
    return this.get(user, requestId);
  },

  async returnToRequester(user, requestId, body) {
    const request = await loadUrgentRequest(requestId);
    assertCanProcessPo(user, await repo.findByRequestId(requestId));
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
      const request = await loadUrgentRequest(requestId);
      const record = await repo.findByRequestId(requestId);
      assertCanProcessPo(user, record);
      if (request.status !== REQUEST_STATUS.URGENT_SUBMITTED) {
        throw new ApiError(400, "This request is not waiting for a purchase order");
      }

      const supplier = await loadSupplier(clean(body.supplier_id) || record?.supplier_id);
      const vat = vatRate(body.vat_percentage, true);
      const prices = await readPrices(requestId, body.items, true);

      const required = {
        university_campus: "campus",
        delivery_location: "delivery location",
        requesting_office: "requesting office",
        delivery_deadline: "delivery deadline",
        payment_terms: "payment terms",
      };
      const missing = Object.entries(required).filter(([k]) => !clean(body[k])).map(([, label]) => label);
      if (missing.length) throw new ApiError(400, `Still needed: ${missing.join(", ")}`);

      const supplyDays = Number(clean(body.supply_days)) || 30;
      const poItems = prices.map((it, i) => ({
        itemNo: i + 1,
        requestItemId: it.request_item_id,
        itemName: it.item_name,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unit_price),
        totalPrice: round2(Number(it.unit_price) * Number(it.quantity)),
      }));
      const totals = poTotals(poItems, vat);
      const poNumber = await repo.nextPoNumber();

      await repo.saveItemPrices(requestId, prices, user.id);
      await repo.upsert(requestId, {
        ...supplierFields(supplier),
        vat_percentage: vat,
        po_number: poNumber,
        po_date: new Date().toISOString().slice(0, 10),
        po_amount: totals.total,
        po_notes: clean(body.notes),
        po_campus: clean(body.university_campus),
        po_delivery_location: clean(body.delivery_location),
        po_requesting_office: clean(body.requesting_office),
        po_requesting_office_title: clean(body.requesting_office_title),
        po_contact_phone: clean(body.contact_phone),
        po_supply_days: supplyDays,
        po_delivery_deadline: clean(body.delivery_deadline),
        po_payment_terms: clean(body.payment_terms),
        po_items: JSON.stringify(poItems),
        po_generated_at: new Date(),
        po_generated_by: user.id,
      });
      if (files.length) await repo.addFiles(requestId, "PO", files, user.id);
      await repo.setRequestStatus(requestId, REQUEST_STATUS.URGENT_PO_GENERATED);
      await budgetService.recordUrgentPurchaseOrder(request.id, totals.total);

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

  async purchaseOrderDocument(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    await assertCanViewRequest(user, request);
    const r = await repo.findByRequestId(requestId);
    if (!r?.po_generated_at || !r.po_items) throw new ApiError(404, "The purchase order has not been generated yet");
    return {
      po_number: r.po_number,
      job_number: request.request_id,
      items: r.po_items,
      supplier_name: r.supplier_name,
      supplier_address: r.supplier_address,
      supplier_mobile: r.supplier_phone,
      university_campus: r.po_campus,
      requesting_office: r.po_requesting_office,
      requesting_office_title: r.po_requesting_office_title,
      contact_phone: r.po_contact_phone,
      supply_days: r.po_supply_days,
      vat_percentage: r.vat_percentage === null ? 0 : Number(r.vat_percentage),
      created_at: r.po_generated_at,
    };
  },

  async voucherDraft(user, requestId) {
    if (!canPrepareVoucher(user)) throw new ApiError(403, "Only the Manage Assistant can prepare payment vouchers");
    const request = await loadUrgentRequest(requestId);
    const r = await repo.findByRequestId(requestId);
    if (!r?.po_generated_at || !r.po_items) throw new ApiError(400, "Generate the purchase order first");
    if (r.voucher_id) throw new ApiError(400, "A payment voucher has already been made for this request");

    const vat = r.vat_percentage === null ? 0 : Number(r.vat_percentage);
    const items = typeof r.po_items === "string" ? JSON.parse(r.po_items) : r.po_items;
    const totals = poTotals(items, vat);
    const year = new Date().getFullYear();
    const last = await voucherRepository.lastAnnexures();
    const lastAnn = last?.annexures && Object.keys(last.annexures).length ? last.annexures : null;

    return {
      poId: null,
      poNumber: r.po_number,
      jobNumber: request.request_id,
      supplierName: r.supplier_name,
      payeeAddress: r.supplier_address || "",
      orderNo: r.po_number,
      authorityRef: request.request_id,
      approvalLabel: "Urgent Purchase Approval",
      isPartial: false,
      financialYear: year,
      voucherDate: new Date().toISOString().slice(0, 10),
      nextNo: {
        R: await voucherRepository.nextVoucherNo("R", year),
        C: await voucherRepository.nextVoucherNo("C", year),
      },
      description: [...new Set(items.map((i) => i.itemName))].join(", "),
      invoiceNo: r.delivery_note_ref || "",
      deliveryNotes: [],
      lineItems: items.map((i) => ({
        itemName: i.itemName,
        quantity: Number(i.quantity),
        rate: Number(i.unitPrice),
        vatPercentage: vat,
        amount: round2(Number(i.quantity) * Number(i.unitPrice) * (1 + vat / 100)),
      })),
      amountWithoutVat: totals.net,
      vatPercentage: vat,
      vatAmount: totals.vatAmount,
      payableAmount: totals.total,
      stampFee: stampFor(totals.total),
      stampRule: STAMP_DUTY,
      annexures: { ...DEFAULT_ANNEXURES, ...(lastAnn || {}) },
      ledgerFolio: "",
      objectCodes: await voucherRepository.listObjectCodes(),
    };
  },

  async createVoucher(user, requestId, body = {}) {
    const draft = await this.voucherDraft(user, requestId);
    const request = await loadUrgentRequest(requestId);
    const r = await repo.findByRequestId(requestId);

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
    if (await voucherRepository.voucherNoTaken(type, year, voucherNo)) {
      throw new ApiError(409, `Voucher ${type} - ${voucherNo} already exists for ${year}. Use another number.`);
    }

    const payable = draft.payableAmount;
    const stamp = body.stampFee === undefined || body.stampFee === null || body.stampFee === ""
      ? stampFor(payable)
      : Number(body.stampFee);
    if (!Number.isFinite(stamp) || stamp < 0 || stamp >= payable) throw new ApiError(400, "Stamp fee is not valid");
    const ann = body.annexures && typeof body.annexures === "object" ? body.annexures : {};
    const short = (v) => String(v ?? "").trim().slice(0, 20);

    const saved = await voucherRepository.insertVoucher({
      jobId: null,
      poId: null,
      deliveryNoteId: null,
      supplierName: r.supplier_name,
      supplierCode: r.supplier_id ? String(r.supplier_id) : null,
      deliveryNoteReference: r.delivery_note_ref || null,
      poNumber: r.po_number,
      jobNumber: request.request_id,
      payableAmount: payable,
      department: request.department || r.po_requesting_office,
      voucherDate: body.voucherDate || new Date().toISOString().slice(0, 10),
      lineItems: draft.lineItems,
      isPartial: false,
      raisedBy: user.id,
      voucherType: type,
      voucherNo,
      financialYear: year,
      objectCode,
      invoiceNo,
      inventoryNo: String(body.inventoryNo || "").trim(),
      ledgerFolio: String(body.ledgerFolio || "").trim(),
      description,
      orderNo: String(body.orderNo || r.po_number).trim(),
      approvalLabel: String(body.approvalLabel || draft.approvalLabel).trim(),
      authorityRef: String(body.authorityRef || request.request_id).trim(),
      payeeAddress: String(body.payeeAddress ?? r.supplier_address ?? "").trim(),
      amountWithoutVat: draft.amountWithoutVat,
      vatPercentage: draft.vatPercentage,
      vatAmount: draft.vatAmount,
      stampFee: round2(stamp),
      netPayable: round2(payable - stamp),
      amountWords: amountInWords(payable),
      annexures: {
        count: short(ann.count), invoice: short(ann.invoice), inventory: short(ann.inventory),
        order: short(ann.order), approval: short(ann.approval),
      },
    });
    await voucherRepository.touchObjectCode(objectCode, type, user.id);
    await repo.upsert(requestId, { voucher_id: saved.id });

    return {
      id: saved.id,
      voucherNumber: `${saved.voucher_type} - ${saved.voucher_no}`,
      netPayable: Number(saved.net_payable),
    };
  },

  async complete(user, requestId) {
    const request = await loadUrgentRequest(requestId);
    assertCanProcessPo(user, await repo.findByRequestId(requestId));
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

  async assigned(user) {
    return repo.listQueue(user.id);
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
