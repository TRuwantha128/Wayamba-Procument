import { query } from "../config/db.js";

const UPDATABLE = [
  "supplier_name", "supplier_phone", "supplier_email", "supplier_address",
  "quotation_ref", "quotation_date", "quotation_amount", "quotation_recorded_at",
  "delivered_on", "delivery_note_ref", "delivery_remarks", "delivery_recorded_at",
  "submitted_at", "submitted_by", "return_reason", "returned_at", "returned_by",
  "po_number", "po_date", "po_amount", "po_notes", "po_generated_at", "po_generated_by",
  "completed_at", "completed_by",
];

export const urgentProcurementRepository = {
  async findByRequestId(requestId) {
    const { rows } = await query(
      `SELECT up.*,
              sb.full_name AS submitted_by_name,
              rb.full_name AS returned_by_name,
              pb.full_name AS po_generated_by_name,
              cb.full_name AS completed_by_name
       FROM urgent_procurements up
       LEFT JOIN users sb ON sb.id = up.submitted_by
       LEFT JOIN users rb ON rb.id = up.returned_by
       LEFT JOIN users pb ON pb.id = up.po_generated_by
       LEFT JOIN users cb ON cb.id = up.completed_by
       WHERE up.purchase_request_id = $1`,
      [requestId],
    );
    return rows[0] || null;
  },

  async upsert(requestId, fields) {
    const keys = Object.keys(fields).filter((k) => UPDATABLE.includes(k));
    await query(
      `INSERT INTO urgent_procurements (purchase_request_id)
       VALUES ($1)
       ON CONFLICT (purchase_request_id) DO NOTHING`,
      [requestId],
    );
    if (keys.length === 0) return this.findByRequestId(requestId);
    const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
    await query(
      `UPDATE urgent_procurements
       SET ${sets}, updated_at = NOW()
       WHERE purchase_request_id = $1`,
      [requestId, ...keys.map((k) => fields[k])],
    );
    return this.findByRequestId(requestId);
  },

  async setRequestStatus(requestId, status) {
    const { rows } = await query(
      `UPDATE purchase_requests SET status = $2, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [requestId, status],
    );
    return rows[0] || null;
  },

  async addFiles(requestId, kind, files, userId) {
    const saved = [];
    for (const f of files) {
      const { rows } = await query(
        `INSERT INTO urgent_procurement_files
           (purchase_request_id, kind, file_path, stored_name, original_name, file_type, file_size, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, purchase_request_id, kind, original_name, file_type, file_size, uploaded_by, uploaded_at`,
        [requestId, kind, f.path, f.filename, f.originalname, f.mimetype, f.size, userId],
      );
      saved.push(rows[0]);
    }
    return saved;
  },

  async listFiles(requestId) {
    const { rows } = await query(
      `SELECT f.id, f.kind, f.original_name, f.file_type, f.file_size, f.uploaded_by, f.uploaded_at,
              u.full_name AS uploaded_by_name
       FROM urgent_procurement_files f
       LEFT JOIN users u ON u.id = f.uploaded_by
       WHERE f.purchase_request_id = $1
         AND f.deleted_at IS NULL
       ORDER BY f.uploaded_at ASC`,
      [requestId],
    );
    return rows;
  },

  async findFile(fileId) {
    const { rows } = await query(`SELECT * FROM urgent_procurement_files WHERE id = $1 AND deleted_at IS NULL`, [fileId]);
    return rows[0] || null;
  },

  async deleteFile(fileId, userId = null) {
    const { rows } = await query(
      `UPDATE urgent_procurement_files
       SET deleted_at = NOW(), deleted_by = $2
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [fileId, userId],
    );
    return rows[0] || null;
  },

  async listQueue() {
    const { rows } = await query(
      `SELECT pr.*,
              u.full_name AS requester_name,
              up.supplier_name,
              up.quotation_amount,
              up.submitted_at,
              up.po_number,
              (SELECT json_agg(json_build_object(
                 'id', ri.id,
                 'item_name', ri.item_name,
                 'estimated_cost', ri.estimated_cost,
                 'quantity', ri.quantity,
                 'item_type', ri.item_type
               ) ORDER BY ri.id)
               FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS items
       FROM purchase_requests pr
       JOIN urgent_procurements up ON up.purchase_request_id = pr.id
       LEFT JOIN users u ON u.id = pr.requester_id
       WHERE pr.status IN ('URGENT_SUBMITTED', 'URGENT_PO_GENERATED')
       ORDER BY up.submitted_at ASC NULLS LAST`,
    );
    return rows;
  },
};
