import { ApiError } from "../utils/apiError.js";
import { supplierQuotationRepository as repo } from "../repositories/supplierQuotationRepository.js";
import { quotationRepository } from "../repositories/Quotationrepository.js";
import { quotationService } from "./Quotationservice.js";
import { jobRepository } from "../repositories/jobRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { notificationService } from "./notificationService.js";
import { mailService } from "./mailService.js";
import { supplierPushService } from "./supplierPushService.js";
import { removeStoredFile, readStoredFile } from "../utils/storage.js";

const hasPerm = (user, p) => (user?.permissions || []).map((x) => x.toUpperCase()).includes(p);
const canManagePortal = (user) => hasPerm(user, "SUPPLIER_PORTAL");

export const todayColombo = () => new Date().toLocaleDateString("en-CA", { timeZone: process.env.TZ || "Asia/Colombo" });
const nice = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const text = (v, max) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const portalUrl = (origin, path = "") => `${String(process.env.SUPPLIER_PORTAL_URL || process.env.PUBLIC_URL || origin || "").replace(/\/+$/, "")}/supplier${path}`;
const discard = (files = []) => files.forEach((f) => removeStoredFile(f.path));

// What the supplier can do with one quotation request right now.
export const quotationState = (row, today = todayColombo()) => {
  const locked = !!row.tec_locked || row.job_status !== "IN_PROCUREMENT";
  const beforeDeadline = !!row.submission_deadline && today <= row.submission_deadline;
  const lateOpen = !!row.late_allowed_until && today <= row.late_allowed_until;
  const canSubmit = !locked && (beforeDeadline || lateOpen);
  const online = !!row.last_submitted_at;
  const received = !!row.quotation_received;

  let key;
  let label;
  if (locked) {
    key = received ? "evaluation" : "closed";
    label = received ? "Under evaluation" : "Closed";
  } else if (canSubmit) {
    key = online ? "submitted" : "open";
    label = online ? "Submitted, you can still change it" : !beforeDeadline ? "Open, late submission allowed" : "Open";
  } else {
    key = received ? "received" : "closed";
    label = received ? "Received" : "Closed, deadline passed";
  }
  return {
    key,
    label,
    can_submit: canSubmit,
    late_allowed: lateOpen && !beforeDeadline,
    closes_on: canSubmit ? (beforeDeadline ? row.submission_deadline : row.late_allowed_until) : null,
    submitted_online: online,
    received_by_university: received && !online,
  };
};

const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const letterAttachment = async (l) => {
  if (!l.letter_file_path) return [];
  try {
    return [{ filename: l.letter_file_name || "Quotation letter.pdf", content: await readStoredFile(l.letter_file_path), contentType: "application/pdf" }];
  } catch {
    return [];
  }
};

export const supplierQuotationService = {
  // Each supplier's own letter (PDF made in the browser), sent as letter_<supplierId>.
  async saveLetterFiles(jobId, files = [], recipients = []) {
    const job = await jobRepository.findById(jobId);
    const byId = new Map(recipients.map((s) => [String(s.id), s]));
    for (const f of files) {
      const m = /^letter_(\d+)$/.exec(f.fieldname || "");
      const supplier = m ? byId.get(m[1]) : null;
      if (!supplier) {
        removeStoredFile(f.path);
        continue;
      }
      const name = `Quotation request ${safeName(String(job?.job_number || "").replace(/\//g, "-"))} - ${safeName(supplier.name)}.pdf`;
      const { saved, oldPath } = await repo.saveLetterFile(jobId, supplier.id, f.path, name);
      if (!saved) removeStoredFile(f.path);
      else if (oldPath && oldPath !== f.path) removeStoredFile(oldPath);
    }
  },

  async letterForSupplier(account, jobId) {
    const row = await repo.findForSupplier(jobId, account.supplier_id);
    if (!row?.letter_file_path) throw new ApiError(404, "The quotation letter is not available.");
    return { path: row.letter_file_path, name: row.letter_file_name || "Quotation letter.pdf" };
  },

  async letterForStaff(user, jobId, supplierId) {
    const allowed = ["MANAGE_QUOTATIONS", "VIEW_PROCUREMENT", "MANAGE_SUPPLIERS", "MANAGE_ASSISTANT", "MANAGE_DELIVERY", "SUPPLIER_PORTAL"];
    if (!allowed.some((p) => hasPerm(user, p))) throw new ApiError(403, "Access denied");
    const row = await repo.letterFile(jobId, supplierId);
    if (!row?.letter_file_path) throw new ApiError(404, "No letter was saved for this supplier.");
    return { path: row.letter_file_path, name: row.letter_file_name || "Quotation letter.pdf" };
  },

  // Called after the Manage Assistant sends the quotation letters.
  async afterLettersSent(jobId, payload = {}, origin) {
    await repo.saveLetterDetails(jobId, payload);
    const letters = await repo.lettersForJob(jobId);
    for (const l of letters.filter((x) => x.has_login)) {
      supplierPushService.notifySuppliers([l.supplier_id], {
        title: "New quotation request",
        body: `${l.job_number}: closes ${nice(l.submission_deadline)}. Tap to see the items.`,
        url: `/supplier/quotations/${jobId}`,
        tag: `quotation-${jobId}`,
      });
    }
    for (const l of letters) {
      const to = [...new Set([l.email, l.login_email].filter(Boolean).map((e) => e.toLowerCase()))];
      if (!to.length) continue;
      await mailService.send({
        to: to.join(", "),
        attachments: await letterAttachment(l),
        subject: `Request for quotation: ${l.job_number}`,
        text:
          `Dear ${l.name},\n\nWayamba University of Sri Lanka invites your quotation for job ${l.job_number}.\n` +
          (l.letter_file_path ? "The quotation letter is attached.\n" : "") +
          `Closing date: ${nice(l.submission_deadline)}\n\n` +
          (l.has_login
            ? `See the items and send your prices on the supplier portal:\n${portalUrl(origin, `/quotations/${jobId}`)}\n\n`
            : (l.letter_file_path ? "" : "The quotation letter will reach you from the supply branch. ") +
              "To quote online, ask the supply branch for a supplier portal login.\n\n") +
          "Supply Branch, Wayamba University of Sri Lanka",
      });
    }
  },

  // ── Supplier ─────────────────────────────────────────────────────────────
  async list(account) {
    const today = todayColombo();
    const rows = await repo.listForSupplier(account.supplier_id);
    return rows.map((r) => ({
      job_id: r.job_id,
      job_number: r.job_number,
      sent_at: r.sent_at,
      submission_deadline: r.submission_deadline,
      item_count: r.item_count,
      quoted_price: r.last_submitted_at ? r.quoted_price : null,
      last_submitted_at: r.last_submitted_at,
      state: quotationState(r, today),
    }));
  },

  async detail(account, jobId) {
    const row = await repo.findForSupplier(jobId, account.supplier_id);
    if (!row) throw new ApiError(404, "Quotation request not found");
    const [items, prices, documents] = await Promise.all([
      repo.jobItems(jobId),
      repo.myPrices(jobId, account.supplier_id),
      repo.myDocuments(jobId, account.supplier_id),
    ]);
    const showPrices = !!row.last_submitted_at;
    return {
      job_id: row.job_id,
      job_number: row.job_number,
      sent_at: row.sent_at,
      submission_deadline: row.submission_deadline,
      requested_delivery_date: row.requested_delivery_date,
      additional_notes: row.additional_notes,
      late_allowed_until: row.late_allowed_until,
      has_letter: !!row.letter_file_path,
      state: quotationState(row),
      items: items.map((it) => {
        const p = showPrices ? prices.find((x) => String(x.request_item_id) === String(it.request_item_id)) : null;
        return { ...it, price: p || null };
      }),
      submission: showPrices
        ? {
            vat_number: row.vat_number,
            validity: row.validity,
            warranty: row.warranty,
            delivery_period: row.delivery_period,
            notes: row.supplier_notes,
            total: row.quoted_price,
            first_submitted_at: row.first_submitted_at,
            last_submitted_at: row.last_submitted_at,
            submit_count: row.submit_count,
          }
        : null,
      documents: showPrices ? documents : [],
    };
  },

  async submit(account, jobId, body = {}, files = []) {
    try {
      const row = await repo.findForSupplier(jobId, account.supplier_id);
      if (!row) throw new ApiError(404, "Quotation request not found");
      const state = quotationState(row);
      if (!state.can_submit) {
        const locked = row.tec_locked || row.job_status !== "IN_PROCUREMENT";
        throw new ApiError(400, locked
          ? "This quotation is now with the evaluation committee and can no longer be changed."
          : "The closing date has passed. Contact the supply branch if you need more time.");
      }

      let entries = body.items;
      if (typeof entries === "string") {
        try { entries = JSON.parse(entries); } catch { entries = []; }
      }
      entries = Array.isArray(entries) ? entries : [];

      const items = await repo.jobItems(jobId);
      const lines = items.map((it) => {
        const e = entries.find((x) => String(x.request_item_id) === String(it.request_item_id)) || {};
        const unit = Number(e.unit_price);
        const priced = Number.isFinite(unit) && unit > 0;
        const vatRegistered = e.vat_registered === true || e.vat_registered === "true";
        const vat = vatRegistered ? Number(e.vat_percentage || 0) : 0;
        if (priced && (!Number.isFinite(vat) || vat < 0 || vat > 100)) {
          throw new ApiError(400, `VAT % for "${it.item_name}" must be between 0 and 100.`);
        }
        if (Number.isFinite(unit) && unit < 0) throw new ApiError(400, `Unit price for "${it.item_name}" cannot be negative.`);
        return {
          item: it,
          priced,
          unit: priced ? Math.round(unit * 100) / 100 : null,
          vatRegistered: priced && vatRegistered,
          vat: priced ? vat : 0,
          brand: text(e.brand, 120),
          model: text(e.model, 120),
          origin: text(e.country_of_origin, 80),
        };
      });

      if (!lines.some((l) => l.priced)) throw new ApiError(400, "Enter a unit price for at least one item.");
      const missingOrigin = lines.find((l) => l.priced && (!l.brand || !l.origin));
      if (missingOrigin) {
        throw new ApiError(400, `Enter the brand and country of origin for "${missingOrigin.item.item_name}".`);
      }
      const vatNumber = text(body.vat_number, 60);
      if (lines.some((l) => l.vatRegistered) && !vatNumber) {
        throw new ApiError(400, "Enter your VAT registration number, because you charged VAT.");
      }
      const validity = text(body.validity, 120);
      if (!validity) throw new ApiError(400, "Enter how long your quotation is valid (at least 2 months).");

      let total = 0;
      for (const l of lines) {
        await quotationRepository.upsertItemPrice(
          jobId, account.supplier_id, l.item.purchase_request_id, l.item.request_item_id,
          l.unit, l.item.quantity, l.vat, l.vatRegistered,
          { brand: l.brand, model: l.model, countryOfOrigin: l.origin },
        );
        if (l.priced) total += l.unit * Number(l.item.quantity || 1);
      }

      const updated = await quotationRepository.upsertSupplierQuotation(jobId, account.supplier_id, {
        quotationReceived: true,
        quotedPrice: Math.round(total * 100) / 100,
        submissionDate: todayColombo(),
        evaluationResult: row.evaluation_result,
      });
      if (!updated) throw new ApiError(400, "Your company is no longer invited for this job.");

      for (const f of files) {
        await quotationRepository.saveQuotationDocument(jobId, account.supplier_id, f.path, f.mimetype, f.originalname);
      }

      await repo.saveSubmission({
        jobId,
        supplierId: account.supplier_id,
        accountId: account.id,
        vatNumber,
        validity,
        warranty: text(body.warranty, 120),
        deliveryPeriod: text(body.delivery_period, 120),
        notes: text(body.notes, 2000),
      });

      const job = await jobRepository.findById(jobId);
      let notify = job?.assigned_clerk_id ? [job.assigned_clerk_id] : [];
      if (!notify.length) notify = (await userRepository.findByPermission("MANAGE_QUOTATIONS")).map((u) => u.id);
      const supplierName = account.supplier_name || "A supplier";
      await notificationService.notifyUsers(notify, {
        eventType: "SUPPLIER_QUOTATION_SUBMITTED",
        entityId: jobId,
        subject: `${row.last_submitted_at ? "Quotation updated" : "Quotation received"} online: ${supplierName} (${row.job_number})`,
        message: `${supplierName} ${row.last_submitted_at ? "updated its" : "sent its"} quotation for ${row.job_number} on the supplier portal. Total Rs. ${total.toLocaleString("en-LK", { minimumFractionDigits: 2 })}.`,
      });

      return this.detail(account, jobId);
    } catch (err) {
      discard(files);
      throw err;
    }
  },

  async deleteDocument(account, jobId, docId) {
    const row = await repo.findForSupplier(jobId, account.supplier_id);
    if (!row) throw new ApiError(404, "Quotation request not found");
    if (!quotationState(row).can_submit) throw new ApiError(400, "This quotation can no longer be changed.");
    const doc = await quotationRepository.getDocumentById(docId);
    if (!doc || Number(doc.job_id) !== Number(jobId) || String(doc.supplier_id) !== String(account.supplier_id)) {
      throw new ApiError(404, "Document not found");
    }
    await quotationService.deleteDocument(jobId, docId);
    return { deleted: true };
  },

  async documentForSupplier(account, docId) {
    const doc = await quotationRepository.getDocumentById(docId);
    if (!doc || String(doc.supplier_id) !== String(account.supplier_id)) throw new ApiError(404, "Document not found");
    return doc;
  },

  // ── Supply branch ────────────────────────────────────────────────────────
  async allowLate(user, jobId, supplierId, body = {}, origin) {
    if (!canManagePortal(user)) throw new ApiError(403, "You don't have the Supplier Portal permission to allow a late quotation");
    const row = await repo.findForSupplier(jobId, supplierId);
    if (!row) throw new ApiError(404, "This supplier was not sent a quotation request for this job");
    if (row.tec_locked || row.job_status !== "IN_PROCUREMENT") {
      throw new ApiError(400, "The price schedule is with the TEC Board or already evaluated, so it cannot take new quotations.");
    }

    const until = body.until ? String(body.until).slice(0, 10) : null;
    if (until === null) {
      await repo.setLateAllowance(jobId, supplierId, { until: null, reason: null, userId: user.id });
      await adminRepository.logAction(user.id, "QUOTATION_LATE_ALLOWANCE_REMOVED", "job", jobId, { supplier_id: supplierId });
      return { late_allowed_until: null };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < todayColombo()) {
      throw new ApiError(400, "Choose a date from today onwards.");
    }
    const reason = text(body.reason, 300);
    await repo.setLateAllowance(jobId, supplierId, { until, reason, userId: user.id });
    await adminRepository.logAction(user.id, "QUOTATION_LATE_ALLOWED", "job", jobId, { supplier_id: supplierId, until, reason });

    const letters = await repo.lettersForJob(jobId);
    const l = letters.find((x) => String(x.supplier_id) === String(supplierId));
    if (l?.has_login) {
      supplierPushService.notifySuppliers([l.supplier_id], {
        title: "More time to quote",
        body: `${l.job_number}: you can send your quotation until ${nice(until)}.`,
        url: `/supplier/quotations/${jobId}`,
        tag: `quotation-${jobId}`,
      });
    }
    if (l) {
      const to = [...new Set([l.email, l.login_email].filter(Boolean).map((e) => e.toLowerCase()))];
      if (to.length) {
        mailService.send({
          to: to.join(", "),
          replyTo: user.email,
          subject: `More time to quote: ${l.job_number}`,
          text:
            `Dear ${l.name},\n\nThe supply branch has allowed you to send your quotation for ${l.job_number} until ${nice(until)}.\n\n` +
            (l.has_login ? `Send it on the supplier portal: ${portalUrl(origin, `/quotations/${jobId}`)}\n\n` : "") +
            "Supply Branch, Wayamba University of Sri Lanka",
        }).catch(() => {});
      }
    }
    return { late_allowed_until: until };
  },
};
