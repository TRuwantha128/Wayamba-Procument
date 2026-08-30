import { query } from "../config/db.js";
import crypto from "crypto";

export const deliveryRepository = {
  async createConfirmation(poId, jobId) {
    const token = crypto.randomBytes(32).toString("hex");
    const { rows } = await query(
      `INSERT INTO delivery_confirmations
         (po_id, job_id, token, status,
          quantity_delivered, delivery_date, confirmed_by_name, confirmed_by_email)
       VALUES ($1, $2, $3, 'PENDING', 0, NOW(), '', '')
       ON CONFLICT (po_id)
       DO UPDATE SET token = EXCLUDED.token, updated_at = NOW()
       RETURNING *`,
      [poId, jobId, token]
    );
    return rows[0];
  },

  async getConfirmationByToken(token) {
    const { rows } = await query(
      `SELECT dc.*,
              po.po_number, po.supplier_name, po.delivery_location,
              po.requesting_office, po.delivery_deadline,
              po.items as po_items, po.total_amount,
              j.job_number
       FROM delivery_confirmations dc
       JOIN purchase_orders po ON dc.po_id = po.id
       JOIN jobs j ON dc.job_id = j.id
       WHERE dc.token = $1`,
      [token]
    );
    return rows[0] || null;
  },

  async getConfirmationByPoId(poId) {
    const { rows } = await query(
      `SELECT dc.*,
              po.po_number, po.supplier_name, po.delivery_location,
              po.requesting_office, po.delivery_deadline,
              po.items as po_items, po.total_amount,
              j.job_number
       FROM delivery_confirmations dc
       JOIN purchase_orders po ON dc.po_id = po.id
       JOIN jobs j ON dc.job_id = j.id
       WHERE dc.po_id = $1`,
      [poId]
    );
    return rows[0] || null;
  },

  // Get only the items from purchase_requests belonging to a specific requester for this job.
  // Used to filter what the requester sees on the delivery confirmation page.
  async getItemsByRequesterAndJob(jobId, requesterId) {
    const { rows } = await query(
      `SELECT
         ri.item_name,
         ri.quantity,
         ri.item_description,
         pr.request_id,
         pr.department
       FROM job_items ji
       JOIN purchase_requests pr  ON ji.purchase_request_id = pr.id
       JOIN request_items ri      ON ri.purchase_request_id = pr.id
       WHERE ji.job_id = $1
         AND pr.requester_id = $2
       ORDER BY pr.id, ri.id`,
      [jobId, requesterId]
    );
    return rows;
  },

  async submitConfirmation(token, payload) {
    const { rows } = await query(
      `UPDATE delivery_confirmations
       SET quantity_delivered    = $1,
           delivery_date         = $2,
           remarks               = $3,
           acceptance_confirmed  = $4,
           confirmed_by_name     = $5,
           confirmed_by_email    = $6,
           status                = CASE WHEN $4 THEN 'ACCEPTED' ELSE 'DELIVERED' END,
           token_used            = TRUE,
           updated_at            = NOW()
       WHERE token = $7 AND token_used = FALSE
       RETURNING *`,
      [
        payload.quantityDelivered,
        payload.deliveryDate,
        payload.remarks || null,
        payload.acceptanceConfirmed,
        payload.confirmedByName,
        payload.confirmedByEmail,
        token,
      ]
    );
    return rows[0] || null;
  },

  async createDeliveryNote(data) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await query(
      `SELECT COUNT(*) FROM delivery_notes`
    );
    const count = parseInt(countRows[0].count) + 1;
    const noteNumber = `DN-${year}-${String(count).padStart(4, "0")}`;

    const { rows } = await query(
      `INSERT INTO delivery_notes
         (delivery_confirmation_id, po_id, job_id, note_number,
          supplier_name, department, item_details, quantities_delivered,
          delivery_date, confirmed_by, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        data.confirmationId,
        data.poId,
        data.jobId,
        noteNumber,
        data.supplierName,
        data.department,
        JSON.stringify(data.itemDetails),
        JSON.stringify(data.quantitiesDelivered),
        data.deliveryDate,
        data.confirmedBy,
        data.remarks || null,
      ]
    );
    return rows[0];
  },

  async getDeliveryNoteByPoId(poId) {
    const { rows } = await query(
      `SELECT dn.*,
              po.po_number, po.requesting_office,
              j.job_number
       FROM delivery_notes dn
       JOIN purchase_orders po ON dn.po_id = po.id
       JOIN jobs j ON dn.job_id = j.id
       WHERE dn.po_id = $1
       ORDER BY dn.generated_at DESC
       LIMIT 1`,
      [poId]
    );
    return rows[0] || null;
  },

  async getPurchaseOrderById(poId) {
    const { rows } = await query(
      `SELECT po.*,
              j.job_number,
              j.id AS job_id
       FROM purchase_orders po
       JOIN jobs j ON po.job_id = j.id
       WHERE po.id = $1`,
      [poId]
    );
    return rows[0] || null;
  },

  // All requesters for a job via job_items (jobs.purchase_request_id is always NULL)
  async getRequestersByJobId(jobId) {
    const { rows } = await query(
      `SELECT DISTINCT
              u.id         AS requester_id,
              u.full_name  AS requester_name,
              u.email      AS requester_email
       FROM job_items ji
       JOIN purchase_requests pr ON ji.purchase_request_id = pr.id
       JOIN users u              ON pr.requester_id = u.id
       WHERE ji.job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async getPurchaseOrdersByJob(jobId) {
    const { rows } = await query(
      `SELECT po.*,
              dc.id             AS confirmation_id,
              dc.status         AS delivery_status,
              dc.token          AS delivery_token,
              dc.token_used,
              dc.quantity_delivered,
              dc.delivery_date  AS confirmed_delivery_date,
              dc.confirmed_by_name,
              dc.acceptance_confirmed,
              dn.note_number    AS delivery_note_number
       FROM purchase_orders po
       LEFT JOIN delivery_confirmations dc ON dc.po_id = po.id
       LEFT JOIN delivery_notes dn         ON dn.po_id = po.id
       WHERE po.job_id = $1
       ORDER BY po.created_at ASC`,
      [jobId]
    );
    return rows;
  },

  async updatePoStatus(poId, status) {
    await query(
      `UPDATE purchase_orders SET status = $1, updated_at = NOW() WHERE id = $2`,
      [status, poId]
    );
  },

  async allPOsAcceptedForJob(jobId) {
    const { rows } = await query(
      `SELECT
         COUNT(*) FILTER (WHERE status != 'ACCEPTED') AS pending_count,
         COUNT(*)                                      AS total_count
       FROM purchase_orders
       WHERE job_id = $1`,
      [jobId]
    );
    const total = parseInt(rows[0].total_count);
    const pending = parseInt(rows[0].pending_count);
    return total > 0 && pending === 0;
  },
  async createDeliveryNoteWithOffice(data) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await query(`SELECT COUNT(*) FROM delivery_notes`);
    const count = parseInt(countRows[0].count) + 1;
    const noteNumber = `DN-${year}-${String(count).padStart(4, "0")}`;

    const { rows } = await query(
      `INSERT INTO delivery_notes
         (delivery_confirmation_id, po_id, job_id, note_number,
          supplier_name, department, requesting_office, item_details, quantities_delivered,
          delivery_date, confirmed_by, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        data.confirmationId,
        data.poId,
        data.jobId,
        noteNumber,
        data.supplierName,
        data.department,
        data.requestingOffice || data.department,
        JSON.stringify(data.itemDetails),
        JSON.stringify(data.quantitiesDelivered),
        data.deliveryDate,
        data.confirmedBy,
        data.remarks || null,
      ]
    );
    return rows[0];
  },

  async createPaymentVoucher(data) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await query(`SELECT COUNT(*) FROM payment_vouchers`);
    const count = parseInt(countRows[0].count) + 1;
    const voucherNumber = `PV-${year}-${String(count).padStart(4, "0")}`;

    const { rows } = await query(
      `INSERT INTO payment_vouchers
         (voucher_number, job_id, po_id, delivery_note_id,
          supplier_name, supplier_code, invoice_reference,
          delivery_note_reference, po_number, job_number,
          payable_amount, department, voucher_date, generated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CURRENT_DATE,$13)
       RETURNING *`,
      [
        voucherNumber,
        data.jobId,
        data.poId,
        data.deliveryNoteId,
        data.supplierName,
        data.supplierCode || null,
        data.invoiceReference || null,
        data.deliveryNoteReference,
        data.poNumber,
        data.jobNumber,
        data.payableAmount,
        data.department,
        data.generatedBy || null,
      ]
    );
    return rows[0];
  },

  async getPaymentVoucherByPoId(poId) {
    const { rows } = await query(
      `SELECT pv.*
       FROM payment_vouchers pv
       WHERE pv.po_id = $1
       ORDER BY pv.created_at DESC
       LIMIT 1`,
      [poId]
    );
    return rows[0] || null;
  },

  async getPaymentVouchersByJobId(jobId) {
    const { rows } = await query(
      `SELECT pv.*
       FROM payment_vouchers pv
       WHERE pv.job_id = $1
       ORDER BY pv.created_at ASC`,
      [jobId]
    );
    return rows;
  },

  async updateRequestStatusesForJob(jobId, status) {
    await query(
      `UPDATE purchase_requests
       SET status = $1, updated_at = NOW()
       WHERE id IN (
         SELECT DISTINCT ji.purchase_request_id
         FROM job_items ji
         WHERE ji.job_id = $2
       )`,
      [status, jobId]
    );
  },
};
