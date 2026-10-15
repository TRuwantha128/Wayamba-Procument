import crypto from "crypto";
import QRCode from "qrcode";
import { ApiError } from "../utils/apiError.js";
import { gatePassRepository as repo } from "../repositories/gatePassRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { notificationService } from "./notificationService.js";
import { mailService } from "./mailService.js";
import { supplierPushService } from "./supplierPushService.js";
import { todayColombo } from "./supplierQuotationService.js";

const hasPerm = (user, p) => (user?.permissions || []).map((x) => x.toUpperCase()).includes(p);
export const isSupplyBranch = (user) => ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"].some((p) => hasPerm(user, p));
const canCreate = (user) => isSupplyBranch(user) || hasPerm(user, "MANAGE_PURCHASE_ORDERS") || hasPerm(user, "MANAGE_DELIVERY");

const QR_PREFIX = "WUGP1:";
const NIC_RE = /^(\d{9}[VvXx]|\d{12})$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const text = (v, max) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const nice = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const portalUrl = (origin, path = "") => `${String(process.env.SUPPLIER_PORTAL_URL || process.env.PUBLIC_URL || origin || "").replace(/\/+$/, "")}/supplier${path}`;
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// CONFIRMED passes past their last valid day show as EXPIRED.
export const passState = (p, today = todayColombo()) => {
  if (p.status === "CONFIRMED" && p.valid_until < today) return "EXPIRED";
  return p.status;
};

const shape = (p, { includeSecrets = false } = {}) => {
  const out = { ...p, state: passState(p) };
  delete out.qr_token;
  if (!includeSecrets) delete out.verify_code;
  return out;
};

const readDetails = (body = {}) => {
  const deliveryDate = String(body.delivery_date || "").slice(0, 10);
  const validUntil = String(body.valid_until || body.delivery_date || "").slice(0, 10);
  if (!ISO_RE.test(deliveryDate)) throw new ApiError(400, "Choose the delivery date.");
  if (!ISO_RE.test(validUntil)) throw new ApiError(400, "Choose the last day the pass can be used.");
  const today = todayColombo();
  if (deliveryDate < today) throw new ApiError(400, "The delivery date cannot be in the past.");
  if (validUntil < deliveryDate) throw new ApiError(400, "The pass must be valid at least until the delivery date.");
  if (validUntil > addDays(deliveryDate, 60)) throw new ApiError(400, "A pass can be valid for at most 60 days after the delivery date.");

  const raw = Array.isArray(body.vehicles) ? body.vehicles : [];
  const vehicles = raw
    .map((v) => ({
      vehicleNumber: text(v.vehicle_number, 20)?.toUpperCase().replace(/\s+/g, " ") || null,
      vehicleType: text(v.vehicle_type, 40),
      driverName: text(v.driver_name, 120),
      driverNic: text(v.driver_nic, 20)?.toUpperCase() || null,
      driverMobile: text(v.driver_mobile, 20),
    }))
    .filter((v) => v.vehicleNumber || v.driverName || v.driverNic || v.driverMobile);
  if (!vehicles.length) throw new ApiError(400, "Add at least one vehicle with its driver.");
  if (vehicles.length > 20) throw new ApiError(400, "A pass can have at most 20 vehicles.");
  vehicles.forEach((v, i) => {
    if (!v.vehicleNumber) throw new ApiError(400, `Vehicle ${i + 1}: enter the vehicle number.`);
    if (!v.driverName) throw new ApiError(400, `Vehicle ${i + 1}: enter the driver's name.`);
    if (v.driverNic && !NIC_RE.test(v.driverNic)) throw new ApiError(400, `Vehicle ${i + 1}: the NIC number is not valid.`);
  });

  return {
    details: {
      deliveryDate,
      validUntil,
      timeWindow: text(body.time_window, 80),
      notes: text(body.notes, 1000),
    },
    vehicles,
  };
};

const notifySupplier = async (pass, origin, { cancelled = false } = {}) => {
  supplierPushService.notifySuppliers([pass.supplier_id], cancelled
    ? { title: "Gate pass cancelled", body: `${pass.pass_number} for ${pass.po_number}. Contact the supply branch before delivering.`, url: `/supplier/deliveries/${pass.id}`, tag: `gatepass-${pass.id}` }
    : { title: "Gate pass ready", body: `${pass.pass_number}: delivery on ${nice(pass.delivery_date)}. Show the QR code at the gate.`, url: `/supplier/deliveries/${pass.id}`, tag: `gatepass-${pass.id}` });
  if (!pass.supplier_email) return;
  await mailService.send({
    to: pass.supplier_email,
    subject: cancelled ? `Gate pass cancelled: ${pass.pass_number}` : `Gate pass for your delivery: ${pass.pass_number}`,
    text: cancelled
      ? `Dear ${pass.supplier_name},\n\nGate pass ${pass.pass_number} for ${pass.po_number} has been cancelled.` +
        `${pass.cancel_reason ? `\nReason: ${pass.cancel_reason}` : ""}\n\nPlease contact the supply branch before delivering.\n\nSupply Branch, Wayamba University of Sri Lanka`
      : `Dear ${pass.supplier_name},\n\nYour gate pass for ${pass.po_number} is ready.\n` +
        `Pass number: ${pass.pass_number}\nDelivery date: ${nice(pass.delivery_date)}${pass.time_window ? `, ${pass.time_window}` : ""}\n` +
        `Valid until: ${nice(pass.valid_until)}\nVehicles: ${pass.vehicles.map((v) => v.vehicle_number).join(", ")}\n\n` +
        `Show the QR code at the university gate. Open it on the supplier portal:\n${portalUrl(origin, `/deliveries/${pass.id}`)}\n\n` +
        "Supply Branch, Wayamba University of Sri Lanka",
  });
};

const supplyBranchUserIds = async () => {
  const ids = new Set();
  for (const p of ["MANAGE_SUPPLIERS", "VIEW_PROCUREMENT"]) {
    (await userRepository.findByPermission(p)).forEach((u) => ids.add(u.id));
  }
  return [...ids];
};

const afterConfirmed = async (pass, user, origin) => {
  if (pass.created_by && String(pass.created_by) !== String(user.id)) {
    await notificationService.notifyUsers([pass.created_by], {
      eventType: "GATE_PASS_CONFIRMED",
      entityId: pass.po_id,
      subject: `Gate pass ${pass.pass_number} confirmed`,
      message: `Supply branch confirmed gate pass ${pass.pass_number} for ${pass.supplier_name} (${pass.po_number}). The supplier can now see the QR code.`,
    });
  }
  notifySupplier(pass, origin).catch(() => {});
};

export const gatePassService = {
  // ── Staff ────────────────────────────────────────────────────────────────
  async create(user, body = {}, origin) {
    if (!canCreate(user)) throw new ApiError(403, "You don't have permission to create gate passes");
    const po = await repo.findPo(Number(body.po_id));
    if (!po) throw new ApiError(404, "Purchase order not found");
    if (po.short_closed) throw new ApiError(400, "This purchase order is closed, so it cannot have a new gate pass.");
    const { details, vehicles } = readDetails(body);

    const confirmNow = isSupplyBranch(user);
    const created = await repo.create(
      {
        ...details,
        poId: po.id,
        jobId: po.job_id,
        supplierId: po.supplier_id,
        deliveryLocation: po.delivery_location,
        status: confirmNow ? "CONFIRMED" : "PENDING",
        qrToken: crypto.randomBytes(24).toString("base64url"),
        verifyCode: String(crypto.randomInt(0, 1000000)).padStart(6, "0"),
        createdBy: user.id,
      },
      vehicles,
    );
    await adminRepository.logAction(user.id, "GATE_PASS_CREATED", "gate_pass", created.id, { pass_number: created.pass_number, po: po.po_number });

    const pass = await repo.findById(created.id);
    if (confirmNow) {
      await afterConfirmed(pass, user, origin);
    } else {
      await notificationService.notifyUsers(await supplyBranchUserIds(), {
        eventType: "GATE_PASS_PENDING",
        entityId: po.id,
        subject: `Gate pass to confirm: ${pass.pass_number}`,
        message: `${pass.supplier_name} delivery on ${nice(pass.delivery_date)} (${po.po_number}), ${vehicles.length} vehicle${vehicles.length === 1 ? "" : "s"}.`,
      });
    }
    return shape(pass, { includeSecrets: true });
  },

  async update(user, id, body = {}, origin) {
    if (!canCreate(user)) throw new ApiError(403, "You don't have permission to change gate passes");
    const pass = await repo.findById(id);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    if (pass.status === "CANCELLED") throw new ApiError(400, "This gate pass is cancelled.");
    if (pass.vehicles.some((v) => v.entered_at)) throw new ApiError(400, "A vehicle has already entered with this pass, so it cannot be changed.");
    const { details, vehicles } = readDetails(body);
    const confirmNow = isSupplyBranch(user);
    await repo.replaceDetails(id, { ...details, status: confirmNow ? "CONFIRMED" : "PENDING", userId: user.id }, vehicles);
    await adminRepository.logAction(user.id, "GATE_PASS_UPDATED", "gate_pass", id, { pass_number: pass.pass_number });
    const updated = await repo.findById(id);
    if (confirmNow) await afterConfirmed(updated, user, origin);
    else {
      await notificationService.notifyUsers(await supplyBranchUserIds(), {
        eventType: "GATE_PASS_PENDING",
        entityId: updated.po_id,
        subject: `Gate pass to confirm: ${updated.pass_number} (changed)`,
        message: `${updated.supplier_name} delivery on ${nice(updated.delivery_date)} (${updated.po_number}) was changed and needs confirming again.`,
      });
    }
    return shape(updated, { includeSecrets: true });
  },

  async confirm(user, id, origin) {
    if (!isSupplyBranch(user)) throw new ApiError(403, "Only supply branch can confirm gate passes");
    const pass = await repo.findById(id);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    if (pass.status !== "PENDING") throw new ApiError(409, "Only a gate pass waiting for confirmation can be confirmed.");
    await repo.setStatus(id, "CONFIRMED", { userId: user.id });
    await adminRepository.logAction(user.id, "GATE_PASS_CONFIRMED", "gate_pass", id, { pass_number: pass.pass_number });
    const updated = await repo.findById(id);
    await afterConfirmed(updated, user, origin);
    return shape(updated, { includeSecrets: true });
  },

  async sendBack(user, id, reason) {
    if (!isSupplyBranch(user)) throw new ApiError(403, "Only supply branch can send a gate pass back");
    const why = text(reason, 500);
    if (!why) throw new ApiError(400, "Say what needs to change.");
    const pass = await repo.findById(id);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    if (pass.status !== "PENDING") throw new ApiError(409, "Only a gate pass waiting for confirmation can be sent back.");
    await repo.setStatus(id, "RETURNED", { userId: user.id, reason: why });
    await adminRepository.logAction(user.id, "GATE_PASS_RETURNED", "gate_pass", id, { pass_number: pass.pass_number, reason: why });
    if (pass.created_by) {
      await notificationService.notifyUsers([pass.created_by], {
        eventType: "GATE_PASS_RETURNED",
        entityId: pass.po_id,
        subject: `Gate pass ${pass.pass_number} sent back`,
        message: why,
      });
    }
    return shape(await repo.findById(id));
  },

  async cancel(user, id, reason, origin) {
    if (!canCreate(user)) throw new ApiError(403, "You don't have permission to cancel gate passes");
    const why = text(reason, 500);
    if (!why) throw new ApiError(400, "Give the reason for cancelling.");
    const pass = await repo.findById(id);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    if (pass.status === "CANCELLED") throw new ApiError(409, "This gate pass is already cancelled.");
    const wasConfirmed = pass.status === "CONFIRMED";
    await repo.setStatus(id, "CANCELLED", { userId: user.id, reason: why });
    await adminRepository.logAction(user.id, "GATE_PASS_CANCELLED", "gate_pass", id, { pass_number: pass.pass_number, reason: why });
    const updated = await repo.findById(id);
    if (wasConfirmed) notifySupplier(updated, origin, { cancelled: true }).catch(() => {});
    return shape(updated);
  },

  async listForPo(user, poId) {
    if (!canCreate(user)) throw new ApiError(403, "Access denied");
    return (await repo.listForPo(poId)).map((p) => shape(p, { includeSecrets: true }));
  },

  async list(user, status) {
    if (!isSupplyBranch(user)) throw new ApiError(403, "Only supply branch can see all gate passes");
    const s = ["PENDING", "CONFIRMED", "RETURNED", "CANCELLED"].includes(status) ? status : null;
    return (await repo.list({ status: s })).map((p) => shape(p, { includeSecrets: true }));
  },

  async staffPass(user, id) {
    if (!canCreate(user)) throw new ApiError(403, "Access denied");
    const pass = await repo.findById(id);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    return pass;
  },

  // ── Supplier ─────────────────────────────────────────────────────────────
  async supplierList(account) {
    return (await repo.listForSupplier(account.supplier_id)).map((p) => shape(p));
  },

  async supplierPass(account, id) {
    const pass = await repo.findById(id);
    const visible = pass && String(pass.supplier_id) === String(account.supplier_id)
      && (pass.status === "CONFIRMED" || (pass.status === "CANCELLED" && pass.confirmed_at));
    if (!visible) throw new ApiError(404, "Gate pass not found");
    const po = await repo.findPo(pass.po_id);
    const items = (Array.isArray(po?.items) ? po.items : []).map((i) => ({ name: i.itemName || i.item_name, quantity: i.quantity }));
    const active = passState(pass) === "CONFIRMED";
    return { ...shape(pass, { includeSecrets: active }), items };
  },

  async supplierQr(account, id) {
    await this.supplierPass(account, id);
    return this.qrSvg(await repo.findById(id));
  },

  // QR as SVG. Only for passes that can be used.
  async qrSvg(pass) {
    if (passState(pass) !== "CONFIRMED") throw new ApiError(400, "This gate pass cannot be used, so it has no QR code.");
    return QRCode.toString(`${QR_PREFIX}${pass.qr_token}`, { type: "svg", errorCorrectionLevel: "M", margin: 1, width: 280 });
  },
};
