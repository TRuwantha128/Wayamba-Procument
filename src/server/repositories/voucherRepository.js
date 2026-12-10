import { query } from "../config/db.js";

export const voucherRepository = {
  async listObjectCodes() {
    const { rows } = await query(
      `SELECT id, code, description, voucher_type, last_used_at
         FROM voucher_object_codes
        ORDER BY last_used_at DESC NULLS LAST, code ASC`
    );
    return rows;
  },

  async createObjectCode({ code, description, voucherType, userId }) {
    const { rows } = await query(
      `INSERT INTO voucher_object_codes (code, description, voucher_type, created_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (code) DO UPDATE
         SET description = COALESCE(EXCLUDED.description, voucher_object_codes.description),
             voucher_type = COALESCE(voucher_object_codes.voucher_type, EXCLUDED.voucher_type)
       RETURNING id, code, description, voucher_type, last_used_at`,
      [code, description || null, voucherType || null, userId || null]
    );
    return rows[0];
  },

  async deleteObjectCode(id) {
    const { rowCount } = await query(`DELETE FROM voucher_object_codes WHERE id = $1`, [id]);
    return rowCount > 0;
  },

  async touchObjectCode(code, voucherType, userId, db = { query }) {
    await db.query(
      `INSERT INTO voucher_object_codes (code, voucher_type, created_by, last_used_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (code) DO UPDATE SET last_used_at = NOW()`,
      [code, voucherType, userId || null]
    );
  },

  async nextVoucherNo(type, year, db = { query }) {
    const { rows } = await db.query(
      `SELECT COALESCE(MAX(NULLIF(regexp_replace(voucher_no, '\\D', '', 'g'), '')::bigint), 0) + 1 AS next
         FROM payment_vouchers
        WHERE voucher_type = $1 AND financial_year = $2`,
      [type, year]
    );
    return String(rows[0].next);
  },

  async voucherNoTaken(type, year, no, db = { query }) {
    const { rows } = await db.query(
      `SELECT 1 FROM payment_vouchers
        WHERE voucher_type = $1 AND financial_year = $2 AND voucher_no = $3 LIMIT 1`,
      [type, year, no]
    );
    return rows.length > 0;
  },

  async lastAnnexures() {
    const { rows } = await query(
      `SELECT annexures, ledger_folio FROM payment_vouchers
        WHERE voucher_type IS NOT NULL
        ORDER BY id DESC LIMIT 1`
    );
    return rows[0] || null;
  },

  async approvalForJob(jobId) {
    const { rows } = await query(
      `SELECT ca.committee_type, j.procurement_method
         FROM jobs j
         LEFT JOIN tec_schedules ts ON ts.job_id = j.id
         LEFT JOIN committee_reports cr ON cr.tec_schedule_id = ts.id
         LEFT JOIN committee_approvals ca ON ca.committee_report_id = cr.id AND ca.decision = 'APPROVED'
        WHERE j.id = $1
        ORDER BY ca.decided_at DESC NULLS LAST
        LIMIT 1`,
      [jobId]
    ).catch(() => ({ rows: [] }));
    return rows[0] || null;
  },

  async insertVoucher(v, db = { query }) {
    const year = new Date().getFullYear();
    const { rows: countRows } = await db.query(`SELECT COUNT(*) FROM payment_vouchers`);
    const voucherNumber = `PV-${year}-${String(parseInt(countRows[0].count) + 1).padStart(4, "0")}`;
    const { rows } = await db.query(
      `INSERT INTO payment_vouchers
         (voucher_number, job_id, po_id, delivery_note_id, supplier_name, supplier_code,
          invoice_reference, delivery_note_reference, po_number, job_number,
          payable_amount, department, voucher_date, line_items, is_partial, raised_by_user,
          voucher_type, voucher_no, financial_year, object_code, invoice_no, inventory_no,
          ledger_folio, description, order_no, approval_label, authority_ref, payee_address,
          amount_without_vat, vat_percentage, vat_amount, stamp_fee, net_payable, amount_words, annexures)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,
               $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35)
       RETURNING *`,
      [
        voucherNumber, v.jobId, v.poId, v.deliveryNoteId || null, v.supplierName, v.supplierCode || null,
        v.invoiceNo || null, v.deliveryNoteReference || null, v.poNumber, v.jobNumber,
        v.payableAmount, v.department || null, v.voucherDate, JSON.stringify(v.lineItems || []), !!v.isPartial, v.raisedBy || null,
        v.voucherType, v.voucherNo, v.financialYear, v.objectCode, v.invoiceNo || null, v.inventoryNo || null,
        v.ledgerFolio || null, v.description || null, v.orderNo || null, v.approvalLabel || null, v.authorityRef || null, v.payeeAddress || null,
        v.amountWithoutVat, v.vatPercentage, v.vatAmount, v.stampFee, v.netPayable, v.amountWords, JSON.stringify(v.annexures || {}),
      ]
    );
    return rows[0];
  },

  async jobPaymentStates(jobIds) {
    if (!jobIds.length) return [];
    const { rows } = await query(
      `WITH po_state AS (
         SELECT po.id, po.job_id, po.status, COALESCE(po.short_closed, FALSE) AS short_closed,
                (SELECT COUNT(*) FROM delivery_receipts r WHERE r.po_id = po.id) AS receipts,
                (SELECT COUNT(*) FROM delivery_receipts r
                   LEFT JOIN payment_vouchers pv ON pv.id = r.voucher_id
                  WHERE r.po_id = po.id
                    AND (r.voucher_id IS NULL OR pv.voucher_type IS NULL)
                    AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.items) x
                                 WHERE COALESCE((x->>'accepted')::numeric, 0) > 0)) AS unbilled,
                (SELECT COUNT(*) FROM payment_vouchers v
                  WHERE v.po_id = po.id AND v.voucher_type IS NOT NULL) AS typed,
                (SELECT MAX(v.created_at) FROM payment_vouchers v
                  WHERE v.po_id = po.id AND v.voucher_type IS NOT NULL) AS last_voucher_at
           FROM purchase_orders po
          WHERE po.job_id = ANY($1::bigint[])
       )
       SELECT j.id AS job_id,
              COUNT(ps.id)::int AS po_count,
              COUNT(ps.id) FILTER (WHERE ps.status = 'ACCEPTED')::int AS po_done,
              COUNT(ps.id) FILTER (
                WHERE ps.unbilled > 0
                   OR (ps.status = 'ACCEPTED' AND NOT ps.short_closed AND ps.receipts = 0 AND ps.typed = 0)
              )::int AS unbilled_receipts,
              COUNT(ps.id) FILTER (
                WHERE ps.status = 'ACCEPTED' AND ps.unbilled = 0 AND (ps.typed > 0 OR ps.short_closed)
              )::int AS paid,
              COALESCE(SUM(ps.typed), 0)::int AS vouchers,
              MAX(ps.last_voucher_at) AS last_voucher_at
         FROM jobs j
         LEFT JOIN po_state ps ON ps.job_id = j.id
        WHERE j.id = ANY($1::bigint[])
        GROUP BY j.id`,
      [jobIds]
    );
    return rows;
  },
};
