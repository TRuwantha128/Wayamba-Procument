import { query } from "../config/db.js";

const REQUEST_COLUMNS = `
  qr.job_id, qr.supplier_id, qr.submission_deadline::text AS submission_deadline, qr.sent_at,
  qr.requested_delivery_date::text AS requested_delivery_date, qr.additional_notes,
  qr.late_allowed_until::text AS late_allowed_until, qr.late_reason,
  qr.letter_file_path, qr.letter_file_name`;

const TEC_LOCK = `
  EXISTS (SELECT 1 FROM tec_schedules ts WHERE ts.job_id = j.id AND ts.tec_decision_status IN ('PENDING', 'APPROVED'))`;

export const supplierQuotationRepository = {
  // Saves a supplier's letter file and returns the file it replaced (to delete).
  async saveLetterFile(jobId, supplierId, filePath, fileName) {
    const { rows } = await query(
      `UPDATE quotation_requests qr SET letter_file_path = $3, letter_file_name = $4
         FROM (SELECT letter_file_path AS old_path FROM quotation_requests WHERE job_id = $1 AND supplier_id = $2) old
        WHERE qr.job_id = $1 AND qr.supplier_id = $2
        RETURNING old.old_path`,
      [jobId, supplierId, filePath, fileName],
    );
    return rows.length ? { saved: true, oldPath: rows[0].old_path } : { saved: false, oldPath: null };
  },

  async letterFile(jobId, supplierId) {
    const { rows } = await query(
      `SELECT letter_file_path, letter_file_name FROM quotation_requests WHERE job_id = $1 AND supplier_id = $2`,
      [jobId, supplierId],
    );
    return rows[0] || null;
  },

  async saveLetterDetails(jobId, { requestedDeliveryDate, additionalNotes }) {
    await query(
      `UPDATE quotation_requests SET requested_delivery_date = $2, additional_notes = $3 WHERE job_id = $1`,
      [jobId, requestedDeliveryDate || null, additionalNotes || null],
    );
  },

  async lettersForJob(jobId) {
    const { rows } = await query(
      `SELECT qr.supplier_id, s.name, s.email, a.email AS login_email, (a.id IS NOT NULL) AS has_login,
              qr.submission_deadline::text AS submission_deadline, j.job_number,
              qr.letter_file_path, qr.letter_file_name
         FROM quotation_requests qr
         JOIN suppliers s ON s.id = qr.supplier_id
         JOIN jobs j ON j.id = qr.job_id
         LEFT JOIN supplier_accounts a ON a.supplier_id = s.id AND a.status = 'active'
        WHERE qr.job_id = $1`,
      [jobId],
    );
    return rows;
  },

  async listForSupplier(supplierId) {
    const { rows } = await query(
      `SELECT ${REQUEST_COLUMNS}, j.job_number, j.status AS job_status, ${TEC_LOCK} AS tec_locked,
              js.quotation_received, js.quoted_price, js.submission_date::text AS submission_date,
              sub.last_submitted_at, sub.submit_count,
              (SELECT COUNT(*)::int FROM job_items ji WHERE ji.job_id = j.id) AS item_count
         FROM quotation_requests qr
         JOIN jobs j ON j.id = qr.job_id
         LEFT JOIN job_suppliers js ON js.job_id = qr.job_id AND js.supplier_id = qr.supplier_id
         LEFT JOIN supplier_quotation_submissions sub ON sub.job_id = qr.job_id AND sub.supplier_id = qr.supplier_id
        WHERE qr.supplier_id = $1
        ORDER BY qr.sent_at DESC
        LIMIT 200`,
      [supplierId],
    );
    return rows;
  },

  async findForSupplier(jobId, supplierId) {
    const { rows } = await query(
      `SELECT ${REQUEST_COLUMNS}, j.job_number, j.status AS job_status, j.procurement_method, ${TEC_LOCK} AS tec_locked,
              js.quotation_received, js.quoted_price, js.submission_date::text AS submission_date, js.evaluation_result,
              sub.vat_number, sub.validity, sub.warranty, sub.delivery_period, sub.supplier_notes,
              sub.first_submitted_at, sub.last_submitted_at, sub.submit_count
         FROM quotation_requests qr
         JOIN jobs j ON j.id = qr.job_id
         LEFT JOIN job_suppliers js ON js.job_id = qr.job_id AND js.supplier_id = qr.supplier_id
         LEFT JOIN supplier_quotation_submissions sub ON sub.job_id = qr.job_id AND sub.supplier_id = qr.supplier_id
        WHERE qr.job_id = $1 AND qr.supplier_id = $2`,
      [jobId, supplierId],
    );
    return rows[0] || null;
  },

  async jobItems(jobId) {
    const { rows } = await query(
      `SELECT ri.id AS request_item_id, ri.purchase_request_id, ri.item_name, ri.item_description,
              ri.technical_specifications, ri.quantity
         FROM job_items ji
         JOIN request_items ri ON ri.id = ji.request_item_id
        WHERE ji.job_id = $1
        ORDER BY ri.id`,
      [jobId],
    );
    return rows;
  },

  async myPrices(jobId, supplierId) {
    const { rows } = await query(
      `SELECT request_item_id, unit_price, quantity, total_price, vat_percentage, vat_received, brand, model, country_of_origin
         FROM supplier_item_prices WHERE job_id = $1 AND supplier_id = $2`,
      [jobId, supplierId],
    );
    return rows;
  },

  async myDocuments(jobId, supplierId) {
    const { rows } = await query(
      `SELECT id, original_name, file_type, uploaded_at FROM quotation_documents
        WHERE job_id = $1 AND supplier_id = $2 ORDER BY uploaded_at`,
      [jobId, supplierId],
    );
    return rows;
  },

  async saveSubmission({ jobId, supplierId, accountId, vatNumber, validity, warranty, deliveryPeriod, notes }) {
    await query(
      `INSERT INTO supplier_quotation_submissions
         (job_id, supplier_id, account_id, vat_number, validity, warranty, delivery_period, supplier_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (job_id, supplier_id) DO UPDATE
         SET account_id = EXCLUDED.account_id, vat_number = EXCLUDED.vat_number, validity = EXCLUDED.validity,
             warranty = EXCLUDED.warranty, delivery_period = EXCLUDED.delivery_period,
             supplier_notes = EXCLUDED.supplier_notes, submit_count = supplier_quotation_submissions.submit_count + 1,
             last_submitted_at = NOW()`,
      [jobId, supplierId, accountId, vatNumber, validity, warranty, deliveryPeriod, notes],
    );
  },

  async submissionsForJob(jobId) {
    const { rows } = await query(
      `SELECT supplier_id, vat_number, validity, warranty, delivery_period, supplier_notes,
              first_submitted_at, last_submitted_at, submit_count
         FROM supplier_quotation_submissions WHERE job_id = $1`,
      [jobId],
    );
    return rows;
  },

  async requestExtrasForJob(jobId) {
    const { rows } = await query(
      `SELECT qr.supplier_id, qr.late_allowed_until::text AS late_allowed_until, qr.late_reason, qr.late_allowed_at,
              u.full_name AS late_allowed_by_name, (qr.letter_file_path IS NOT NULL) AS has_letter,
              EXISTS (SELECT 1 FROM supplier_accounts a WHERE a.supplier_id = qr.supplier_id AND a.status = 'active') AS has_portal_login
         FROM quotation_requests qr
         LEFT JOIN users u ON u.id = qr.late_allowed_by
        WHERE qr.job_id = $1`,
      [jobId],
    );
    return rows;
  },

  async setLateAllowance(jobId, supplierId, { until, reason, userId }) {
    const { rows } = await query(
      `UPDATE quotation_requests
          SET late_allowed_until = $3, late_reason = $4,
              late_allowed_by = CASE WHEN $3::date IS NULL THEN NULL ELSE $5::bigint END,
              late_allowed_at = CASE WHEN $3::date IS NULL THEN NULL ELSE NOW() END
        WHERE job_id = $1 AND supplier_id = $2
        RETURNING job_id`,
      [jobId, supplierId, until, reason, userId],
    );
    return rows[0] || null;
  },
};
