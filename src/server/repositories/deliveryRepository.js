import { query, pool } from "../config/db.js";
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
       JOIN request_items ri      ON ri.id = ji.request_item_id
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
    const { rows } = await query(
      `UPDATE purchase_requests pr
       SET status = $1, updated_at = NOW()
       WHERE pr.id IN (SELECT DISTINCT ji.purchase_request_id FROM job_items ji WHERE ji.job_id = $2)
         AND NOT EXISTS (
           SELECT 1 FROM request_items ri
            WHERE ri.purchase_request_id = pr.id
              AND NOT EXISTS (
                SELECT 1 FROM job_items ji2
                 WHERE ji2.request_item_id = ri.id
                   AND EXISTS (SELECT 1 FROM purchase_orders po WHERE po.job_id = ji2.job_id)
                   AND NOT EXISTS (SELECT 1 FROM purchase_orders po WHERE po.job_id = ji2.job_id AND po.status <> 'ACCEPTED')
              )
         )
       RETURNING pr.id, pr.request_id, pr.requester_id`,
      [status, jobId]
    );
    return rows;
  },

  async getRequestsInJob(jobId) {
    const { rows } = await query(
      `SELECT DISTINCT pr.id, pr.request_id, pr.requester_id, pr.status
         FROM job_items ji JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
        WHERE ji.job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async withTransaction(fn) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async ensureConfirmation(poId, jobId, db = { query }) {
    const token = crypto.randomBytes(32).toString("hex");
    const { rows } = await db.query(
      `INSERT INTO delivery_confirmations
         (po_id, job_id, token, status,
          quantity_delivered, delivery_date, confirmed_by_name, confirmed_by_email)
       VALUES ($1, $2, $3, 'PENDING', 0, NOW(), '', '')
       ON CONFLICT (po_id)
       DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [poId, jobId, token]
    );
    return rows[0];
  },

  async getRequestOwnersForItems(requestItemIds) {
    if (!requestItemIds.length) return [];
    const { rows } = await query(
      `SELECT ri.id AS request_item_id,
              pr.id AS purchase_request_id,
              pr.request_id,
              pr.department,
              pr.requester_id,
              u.full_name AS requester_name,
              u.email AS requester_email
         FROM request_items ri
         JOIN purchase_requests pr ON pr.id = ri.purchase_request_id
         JOIN users u ON u.id = pr.requester_id
        WHERE ri.id = ANY($1::bigint[])`,
      [requestItemIds]
    );
    return rows;
  },

  async getLinesByPo(poId, db = { query }) {
    const { rows } = await db.query(
      `SELECT dl.*, u.full_name AS requester_name, u.email AS requester_email
         FROM delivery_lines dl
         JOIN users u ON u.id = dl.requester_id
        WHERE dl.po_id = $1
        ORDER BY dl.id`,
      [poId]
    );
    return rows;
  },

  async upsertLine(poId, jobId, requesterId) {
    const token = crypto.randomBytes(32).toString("hex");
    const { rows } = await query(
      `INSERT INTO delivery_lines (po_id, job_id, requester_id, token, sent_count, last_sent_at)
       VALUES ($1, $2, $3, $4, 1, NOW())
       ON CONFLICT (po_id, requester_id)
       DO UPDATE SET sent_count = delivery_lines.sent_count + 1,
                     last_sent_at = NOW(),
                     updated_at = NOW()
       RETURNING *`,
      [poId, jobId, requesterId, token]
    );
    return rows[0];
  },

  async getLineByToken(token, db = { query }, lock = false) {
    const { rows } = await db.query(
      `SELECT dl.* FROM delivery_lines dl WHERE dl.token = $1 ${lock ? "FOR UPDATE" : ""}`,
      [token]
    );
    return rows[0] || null;
  },

  async getLinesByRequester(requesterId) {
    const { rows } = await query(
      `SELECT dl.*,
              po.po_number, po.supplier_name, po.delivery_location, po.delivery_deadline,
              po.items AS po_items, po.status AS po_status, po.short_closed, po.short_close_reason,
              j.job_number
         FROM delivery_lines dl
         JOIN purchase_orders po ON po.id = dl.po_id
         JOIN jobs j ON j.id = dl.job_id
        WHERE dl.requester_id = $1
        ORDER BY CASE WHEN dl.status IN ('PENDING','PARTIAL') THEN 0 ELSE 1 END,
                 dl.last_sent_at DESC NULLS LAST`,
      [requesterId]
    );
    return rows;
  },

  async countOpenLinesForRequester(requesterId) {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS count
         FROM delivery_lines dl
         JOIN purchase_orders po ON po.id = dl.po_id
        WHERE dl.requester_id = $1
          AND dl.status IN ('PENDING','PARTIAL')
          AND po.status <> 'ACCEPTED'`,
      [requesterId]
    );
    return rows[0]?.count || 0;
  },

  async getReceiptsByPo(poId, db = { query }) {
    const { rows } = await db.query(
      `SELECT r.*, u.full_name AS requester_name, dn.note_number, pv.voucher_type AS billed_type
         FROM delivery_receipts r
         JOIN users u ON u.id = r.requester_id
         LEFT JOIN delivery_notes dn ON dn.id = r.delivery_note_id
         LEFT JOIN payment_vouchers pv ON pv.id = r.voucher_id
        WHERE r.po_id = $1
        ORDER BY r.created_at ASC, r.id ASC`,
      [poId]
    );
    return rows;
  },

  async insertReceipt(data, db = { query }) {
    const { rows } = await db.query(
      `INSERT INTO delivery_receipts
         (line_id, po_id, job_id, requester_id, receipt_date, received_by_name,
          supplier_reference, remarks, items)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        data.lineId, data.poId, data.jobId, data.requesterId, data.receiptDate,
        data.receivedByName, data.supplierReference || null, data.remarks || null,
        JSON.stringify(data.items),
      ]
    );
    return rows[0];
  },

  async insertDeliveryNote(data, db = { query }) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await db.query(`SELECT COUNT(*) FROM delivery_notes`);
    const noteNumber = `DN-${year}-${String(parseInt(countRows[0].count) + 1).padStart(4, "0")}`;
    const { rows } = await db.query(
      `INSERT INTO delivery_notes
         (delivery_confirmation_id, po_id, job_id, note_number,
          supplier_name, department, requesting_office, item_details, quantities_delivered,
          delivery_date, confirmed_by, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        data.confirmationId, data.poId, data.jobId, noteNumber,
        data.supplierName, data.department, data.requestingOffice || data.department,
        JSON.stringify(data.itemDetails), JSON.stringify(data.quantitiesDelivered),
        data.deliveryDate, data.confirmedBy, data.remarks || null,
      ]
    );
    return rows[0];
  },

  async linkReceiptNote(receiptId, noteId, db = { query }) {
    await db.query(`UPDATE delivery_receipts SET delivery_note_id = $1 WHERE id = $2`, [noteId, receiptId]);
  },

  async setLineStatus(lineId, status, db = { query }) {
    await db.query(`UPDATE delivery_lines SET status = $1, updated_at = NOW() WHERE id = $2`, [status, lineId]);
  },

  async closeOpenLines(poId, status, db = { query }) {
    await db.query(
      `UPDATE delivery_lines SET status = $1, updated_at = NOW()
        WHERE po_id = $2 AND status IN ('PENDING','PARTIAL')`,
      [status, poId]
    );
  },

  async markPoComplete(poId, db = { query }) {
    await db.query(`UPDATE purchase_orders SET status = 'ACCEPTED', updated_at = NOW() WHERE id = $1`, [poId]);
    await db.query(
      `UPDATE delivery_confirmations
          SET status = 'ACCEPTED', acceptance_confirmed = TRUE, token_used = TRUE, updated_at = NOW()
        WHERE po_id = $1`,
      [poId]
    );
  },

  async markPoShortClosed(poId, reason, userId, db = { query }) {
    await db.query(
      `UPDATE purchase_orders
          SET short_closed = TRUE, short_close_reason = $2, closed_at = NOW(), closed_by = $3,
              status = 'ACCEPTED', updated_at = NOW()
        WHERE id = $1`,
      [poId, reason, userId]
    );
    await db.query(
      `UPDATE delivery_confirmations
          SET status = 'ACCEPTED', acceptance_confirmed = TRUE, token_used = TRUE, updated_at = NOW()
        WHERE po_id = $1`,
      [poId]
    );
  },

  async insertVoucher(data, db = { query }) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await db.query(`SELECT COUNT(*) FROM payment_vouchers`);
    const voucherNumber = `PV-${year}-${String(parseInt(countRows[0].count) + 1).padStart(4, "0")}`;
    const { rows } = await db.query(
      `INSERT INTO payment_vouchers
         (voucher_number, job_id, po_id, delivery_note_id,
          supplier_name, supplier_code, invoice_reference,
          delivery_note_reference, po_number, job_number,
          payable_amount, department, voucher_date, line_items, is_partial, raised_by_user)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CURRENT_DATE,$13,$14,$15)
       RETURNING *`,
      [
        voucherNumber, data.jobId, data.poId, data.deliveryNoteId || null,
        data.supplierName, data.supplierCode || null, data.invoiceReference || null,
        data.deliveryNoteReference || null, data.poNumber, data.jobNumber,
        data.payableAmount, data.department || null,
        JSON.stringify(data.lineItems || []), !!data.isPartial, data.raisedBy || null,
      ]
    );
    return rows[0];
  },

  async attachReceiptsToVoucher(receiptIds, voucherId, db = { query }) {
    if (!receiptIds.length) return;
    await db.query(
      `UPDATE delivery_receipts SET voucher_id = $1 WHERE id = ANY($2::bigint[])`,
      [voucherId, receiptIds]
    );
  },

  async countTypedVouchers(poId, db = { query }) {
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS c FROM payment_vouchers WHERE po_id = $1 AND voucher_type IS NOT NULL`,
      [poId]
    );
    return rows[0]?.c || 0;
  },

  async getVouchersByPo(poId) {
    const { rows } = await query(
      `SELECT * FROM payment_vouchers WHERE po_id = $1 ORDER BY id ASC`,
      [poId]
    );
    return rows;
  },

  async getVoucherById(voucherId) {
    const { rows } = await query(`SELECT * FROM payment_vouchers WHERE id = $1`, [voucherId]);
    return rows[0] || null;
  },

  async getDeliveryNoteById(noteId) {
    const { rows } = await query(
      `SELECT dn.*, po.po_number, po.requesting_office AS po_requesting_office, j.job_number,
              r.requester_id AS receipt_requester_id
         FROM delivery_notes dn
         JOIN purchase_orders po ON dn.po_id = po.id
         JOIN jobs j ON dn.job_id = j.id
         LEFT JOIN delivery_receipts r ON r.delivery_note_id = dn.id
        WHERE dn.id = $1`,
      [noteId]
    );
    return rows[0] || null;
  },

  async getRequestItemsForRequests(prIds) {
    if (!prIds.length) return [];
    const { rows } = await query(
      `SELECT ri.id, ri.purchase_request_id, ri.quantity,
              ARRAY(SELECT ji.job_id FROM job_items ji WHERE ji.request_item_id = ri.id) AS job_ids
         FROM request_items ri
        WHERE ri.purchase_request_id = ANY($1::bigint[])`,
      [prIds]
    );
    return rows;
  },

  async getPosForJobs(jobIds) {
    if (!jobIds.length) return [];
    const { rows } = await query(
      `SELECT id, job_id, status, items FROM purchase_orders WHERE job_id = ANY($1::bigint[])`,
      [jobIds]
    );
    return rows;
  },

  async getAllReceiptItemsForPos(poIds) {
    if (!poIds.length) return [];
    const { rows } = await query(
      `SELECT po_id, items FROM delivery_receipts WHERE po_id = ANY($1::bigint[])`,
      [poIds]
    );
    return rows;
  },

  async markRequestsCompleted(prIds) {
    if (!prIds.length) return [];
    const { rows } = await query(
      `UPDATE purchase_requests SET status = 'COMPLETED', updated_at = NOW()
        WHERE id = ANY($1::bigint[]) AND status <> 'COMPLETED'
        RETURNING id, request_id, requester_id`,
      [prIds]
    );
    return rows;
  },
};
