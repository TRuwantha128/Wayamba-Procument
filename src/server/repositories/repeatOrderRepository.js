import { query } from "../config/db.js";

export const repeatOrderRepository = {
  async windowMonths() {
    const { rows } = await query(`SELECT setting_value FROM system_settings WHERE setting_key = 'repeat_order_months'`);
    const n = parseInt(rows[0]?.setting_value, 10);
    return Number.isInteger(n) && n > 0 && n <= 60 ? n : 6;
  },

  async maxTotal() {
    const { rows } = await query(`SELECT setting_value FROM system_settings WHERE setting_key = 'repeat_order_max_total'`);
    const n = parseFloat(rows[0]?.setting_value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  },

  async getItems(itemIds) {
    const { rows } = await query(
      `SELECT ri.id, ri.purchase_request_id, ri.item_name, ri.quantity, ri.estimated_cost,
              ri.technical_specifications, ri.item_type,
              pr.request_id, pr.status AS request_status, pr.procurement_method, pr.requester_id,
              EXISTS (SELECT 1 FROM job_items ji WHERE ji.request_item_id = ri.id) AS in_job
         FROM request_items ri
         JOIN purchase_requests pr ON pr.id = ri.purchase_request_id
        WHERE ri.id = ANY($1::bigint[])`,
      [itemIds]
    );
    return rows;
  },

  async findPreviousPurchases(itemNames, months) {
    if (!itemNames.length) return [];
    const { rows } = await query(
      `SELECT po.id AS po_id, po.po_number, po.created_at AS po_date, po.status AS po_status,
              po.supplier_id, po.supplier_name, po.supplier_email,
              j.id AS job_id, j.job_number,
              lower(btrim(line->>'itemName')) AS name_key,
              line->>'itemName' AS item_name,
              NULLIF(line->>'requestItemId', '')::bigint AS source_item_id,
              COALESCE(NULLIF(line->>'unitPrice', '')::numeric,
                       NULLIF(line->>'totalPrice', '')::numeric / NULLIF(NULLIF(line->>'quantity', '')::numeric, 0),
                       NULLIF(line->>'totalPrice', '')::numeric, 0) AS unit_price,
              COALESCE((line->>'quantity')::numeric, 0) AS quantity,
              COALESCE((line->>'totalPrice')::numeric, 0) AS total_price,
              COALESCE((line->>'vatPercentage')::numeric, 0) AS vat_percentage,
              src.technical_specifications AS source_specs
         FROM purchase_orders po
         JOIN jobs j ON j.id = po.job_id
         CROSS JOIN LATERAL jsonb_array_elements(
           CASE WHEN jsonb_typeof(po.items::jsonb) = 'array' THEN po.items::jsonb ELSE '[]'::jsonb END
         ) line
         LEFT JOIN request_items src ON src.id = NULLIF(line->>'requestItemId', '')::bigint
        WHERE po.created_at >= NOW() - make_interval(months => $2::int)
          AND lower(btrim(line->>'itemName')) = ANY($1::text[])
        ORDER BY po.created_at DESC`,
      [itemNames, months]
    );
    return rows;
  },

  async create({ jobId, reason, reportData, windowMonths, requestedBy }) {
    const { rows } = await query(
      `INSERT INTO repeat_orders (job_id, reason, report_data, window_months, requested_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [jobId, reason, JSON.stringify(reportData), windowMonths, requestedBy]
    );
    return rows[0];
  },

  async setDecision(jobId, { status, userId, notes }) {
    const { rows } = await query(
      `UPDATE repeat_orders
          SET status = $2, approved_by = $3, approved_at = NOW(), decision_notes = $4
        WHERE job_id = $1 AND status = 'PENDING_APPROVAL'
        RETURNING *`,
      [jobId, status, userId, notes || null]
    );
    return rows[0] || null;
  },

  async list() {
    const { rows } = await query(
      `SELECT ro.*, j.job_number, j.status AS job_status, j.assigned_clerk_id,
              clerk.full_name AS clerk_name, req.full_name AS requested_by_name, apr.full_name AS approved_by_name,
              (SELECT COUNT(*) FROM purchase_orders po WHERE po.job_id = j.id)::int AS po_count
         FROM repeat_orders ro
         JOIN jobs j ON j.id = ro.job_id
         LEFT JOIN users clerk ON clerk.id = j.assigned_clerk_id
         LEFT JOIN users req ON req.id = ro.requested_by
         LEFT JOIN users apr ON apr.id = ro.approved_by
        ORDER BY (ro.status = 'PENDING_APPROVAL') DESC, ro.requested_at DESC
        LIMIT 100`
    );
    return rows;
  },

  async get(jobId) {
    const { rows } = await query(
      `SELECT ro.*, j.job_number, j.assigned_clerk_id FROM repeat_orders ro JOIN jobs j ON j.id = ro.job_id WHERE ro.job_id = $1`,
      [jobId]
    );
    return rows[0] || null;
  },

  async releaseJobItems(jobId) {
    const { rows } = await query(`DELETE FROM job_items WHERE job_id = $1 RETURNING purchase_request_id`, [jobId]);
    const requestIds = [...new Set(rows.map((r) => Number(r.purchase_request_id)))];
    if (requestIds.length) {
      await query(
        `UPDATE purchase_requests pr SET status = 'APPROVED', updated_at = NOW()
          WHERE pr.id = ANY($1::bigint[]) AND pr.status = 'PROCUREMENT_STARTED'
            AND NOT EXISTS (SELECT 1 FROM job_items ji WHERE ji.purchase_request_id = pr.id)`,
        [requestIds]
      );
    }
    return requestIds;
  },

  async setJobStatus(jobId, status) {
    await query(`UPDATE jobs SET status = $2 WHERE id = $1`, [jobId, status]);
  },

  async usersWithPermission(permission) {
    const { rows } = await query(
      `SELECT u.id FROM users u JOIN system_roles r ON r.role_key = u.role AND r.is_active = true
        WHERE u.status = 'active' AND r.permissions::jsonb @> $1::jsonb`,
      [JSON.stringify([permission])]
    );
    return rows.map((r) => Number(r.id));
  },

  async requesterIdsForJob(jobId) {
    const { rows } = await query(
      `SELECT DISTINCT pr.requester_id FROM job_items ji JOIN purchase_requests pr ON pr.id = ji.purchase_request_id WHERE ji.job_id = $1`,
      [jobId]
    );
    return rows.map((r) => Number(r.requester_id));
  },
};
