import { query } from "../config/db.js";

export const quotationRepository = {
  async getJobWithSuppliers(jobId) {
  const { rows } = await query(
    `SELECT j.*,
            (
              SELECT COALESCE(SUM(ri2.estimated_cost), 0)
              FROM job_items ji2
              JOIN request_items ri2 ON ri2.id = ji2.request_item_id
              WHERE ji2.job_id = j.id
            ) AS estimated_cost,
            (
              SELECT json_agg(
                jsonb_build_object(
                  'id', ri.id,
                  'purchase_request_id', ri.purchase_request_id,
                  'request_id', pr2.request_id,
                  'department', pr2.department,
                  'item_index', (SELECT COUNT(*) FROM request_items r9
                                  WHERE r9.purchase_request_id = ri.purchase_request_id AND r9.id < ri.id),
                  'estimated_cost', ri.estimated_cost,
                  'item_name', ri.item_name,
                  'item_description', ri.item_description,
                  'technical_specifications', ri.technical_specifications,
                  'quantity', ri.quantity
                ) ORDER BY ri.id
              )
              FROM job_items ji
              JOIN purchase_requests pr2 ON pr2.id = ji.purchase_request_id
              JOIN request_items ri ON ri.id = ji.request_item_id
              WHERE ji.job_id = j.id
            ) AS items,
            (
              SELECT json_agg(
                jsonb_build_object(
                  'id', s.id,
                  'name', s.name,
                  'email', s.email,
                  'quotation_received', js.quotation_received,
                  'quoted_price', js.quoted_price,
                  'submission_date', js.submission_date,
                  'evaluation_result', js.evaluation_result,
                  'documents', (
                    SELECT COALESCE(json_agg(
                      jsonb_build_object(
                        'id', qd.id,
                        'file_path', qd.file_path,
                        'file_type', qd.file_type,
                        'original_name', qd.original_name,
                        'uploaded_at', qd.uploaded_at
                      ) ORDER BY qd.uploaded_at ASC
                    ), '[]'::json)
                    FROM quotation_documents qd
                    WHERE qd.job_id = j.id AND qd.supplier_id = s.id
                  )
                ) ORDER BY s.id
              )
              FROM job_suppliers js
              JOIN suppliers s ON s.id = js.supplier_id
              WHERE js.job_id = j.id
            ) AS suppliers
     FROM jobs j
     WHERE j.id = $1`,
    [jobId]
  );
  if (!rows[0]) return null;

  const job = rows[0];

  if (job.suppliers) {
    job.suppliers.sort((a, b) => {
      const pa = parseFloat(a.quoted_price || 0);
      const pb = parseFloat(b.quoted_price || 0);
      if (pa === 0 && pb === 0) return 0;
      if (pa === 0) return 1;
      if (pb === 0) return -1;
      return pa - pb;
    });
  }

  const { rows: winners } = await query(
    `SELECT supplier_id FROM job_winners WHERE job_id = $1`,
    [jobId]
  );
  job.winner_supplier_ids = winners.map((w) => w.supplier_id);

  return job;
},

  async getItemPricesForJob(jobId) {
    const { rows } = await query(
      `SELECT sip.supplier_id, sip.purchase_request_id, sip.request_item_id, sip.unit_price, sip.quantity, sip.total_price,
              sip.vat_percentage, sip.vat_received, sip.brand, sip.model, sip.country_of_origin
       FROM supplier_item_prices sip
       WHERE sip.job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async upsertItemPrice(jobId, supplierId, purchaseRequestId, requestItemId, unitPrice, quantity, vatPercentage, vatReceived, details = {}) {
    const unit = parseFloat(unitPrice) || 0;
    const qty = parseFloat(quantity) || 1;
    const vat = parseFloat(vatPercentage) || 0;
    const received = vatReceived === true || vatReceived === "true";
    const clean = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const { rows } = await query(
      `INSERT INTO supplier_item_prices (job_id, supplier_id, purchase_request_id, request_item_id, unit_price, quantity, vat_percentage, vat_received, brand, model, country_of_origin)
       VALUES ($1, $2, COALESCE($3, (SELECT purchase_request_id FROM request_items WHERE id = $4)), $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (job_id, supplier_id, request_item_id)
       DO UPDATE SET unit_price = EXCLUDED.unit_price, quantity = EXCLUDED.quantity,
                     vat_percentage = EXCLUDED.vat_percentage, vat_received = EXCLUDED.vat_received,
                     brand = EXCLUDED.brand, model = EXCLUDED.model, country_of_origin = EXCLUDED.country_of_origin
       RETURNING *`,
      [jobId, supplierId, purchaseRequestId || null, requestItemId, unit || null, qty, vat, received,
       clean(details.brand), clean(details.model), clean(details.countryOfOrigin)]
    );
    return rows[0];
  },

  async upsertSupplierQuotation(jobId, supplierId, data) {
    const { quotationReceived, quotedPrice, submissionDate, evaluationResult } = data;
    const { rows } = await query(
      `UPDATE job_suppliers
       SET quotation_received = $3,
           quoted_price = $4,
           submission_date = $5,
           evaluation_result = $6
       WHERE job_id = $1 AND supplier_id = $2
       RETURNING *`,
      [jobId, supplierId, quotationReceived ?? false, quotedPrice ?? null, submissionDate ?? null, evaluationResult ?? null]
    );
    return rows[0];
  },

  async saveQuotationDocument(jobId, supplierId, filePath, fileType, originalName) {
    const { rows } = await query(
      `INSERT INTO quotation_documents (job_id, supplier_id, file_path, file_type, original_name, uploaded_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING *`,
      [jobId, supplierId, filePath, fileType, originalName]
    );
    return rows[0];
  },

  async getDocumentsByJobAndSupplier(jobId, supplierId) {
    const { rows } = await query(
      `SELECT * FROM quotation_documents
       WHERE job_id = $1 AND supplier_id = $2
       ORDER BY uploaded_at ASC`,
      [jobId, supplierId]
    );
    return rows;
  },

  async deleteDocument(jobId, docId) {
    const { rows } = await query(
      `DELETE FROM quotation_documents WHERE id = $1 AND job_id = $2 RETURNING *`,
      [docId, jobId]
    );
    return rows[0] || null;
  },

  async getDocumentById(docId) {
    const { rows } = await query(
      `SELECT * FROM quotation_documents WHERE id = $1`,
      [docId]
    );
    return rows[0] || null;
  },

  async addWinner(jobId, supplierId, clerkId) {
    await query(
      `INSERT INTO job_winners (job_id, supplier_id, selected_by, selected_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (job_id, supplier_id) DO NOTHING`,
      [jobId, supplierId, clerkId]
    );
    await query(
      `UPDATE jobs SET status = 'QUOTATION_EVALUATED', winner_supplier_id = $2 WHERE id = $1`,
      [jobId, supplierId]
    );
    const { rows } = await query(
      `SELECT jw.supplier_id, s.name AS supplier_name
       FROM job_winners jw JOIN suppliers s ON s.id = jw.supplier_id
       WHERE jw.job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async removeWinner(jobId, supplierId) {
    await query(
      `DELETE FROM job_winners WHERE job_id = $1 AND supplier_id = $2`,
      [jobId, supplierId]
    );
    const { rows } = await query(
      `SELECT supplier_id FROM job_winners WHERE job_id = $1 LIMIT 1`,
      [jobId]
    );
    const newWinnerId = rows[0]?.supplier_id || null;
    await query(
      `UPDATE jobs SET winner_supplier_id = $2 WHERE id = $1`,
      [jobId, newWinnerId]
    );
  },

  async getWinners(jobId) {
    const { rows } = await query(
      `SELECT jw.supplier_id, s.name AS supplier_name, s.email AS supplier_email
       FROM job_winners jw JOIN suppliers s ON s.id = jw.supplier_id
       WHERE jw.job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async selectWinner(jobId, supplierId, clerkId) {
    return this.addWinner(jobId, supplierId, clerkId);
  },
  async getSubmissionDeadlines(jobId) {
  const { rows } = await query(
    `SELECT supplier_id, submission_deadline FROM quotation_requests WHERE job_id = $1`,
    [jobId]
  );
  return rows;
},

  async getQuotationRequests(jobId) {
    const { rows } = await query(
      `SELECT supplier_id, submission_deadline, sent_at FROM quotation_requests WHERE job_id = $1`,
      [jobId]
    );
    return rows;
  },
};