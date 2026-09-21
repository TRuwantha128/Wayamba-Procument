import { query } from "../config/db.js";

export const requestRepository = {
  async create(payload) {
    const { rows } = await query(
      `INSERT INTO purchase_requests (
          request_id, requester_id, item_name, item_description, technical_specifications,
          item_type, quantity, estimated_cost, funding_source, justification,
          faculty, department, required_date, attachments, status,
          procurement_method, urgency_justification
       ) VALUES (
          NULL, $1, $2, $3, $4,
          $5, $6, $7, $8, $9,
          $10, $11, $12, $13::jsonb, $14,
          $15, $16
       ) RETURNING *`,
      [
        payload.requesterId,
        payload.items[0].itemName,
        payload.items[0].itemDescription || null,
        payload.items[0].technicalSpecifications,
        payload.items[0].itemType,
        payload.items[0].quantity,
        payload.items[0].estimatedCost,
        payload.fundingSource,
        payload.justification,
        payload.faculty,
        payload.department,
        payload.requiredDate,
        JSON.stringify(payload.attachments || []),
        payload.status,
        payload.procurementMethod || "STANDARD",
        payload.urgencyJustification || null,
      ],
    );
    return rows[0];
  },

  async createItems(purchaseRequestId, items) {
    const insertedItems = [];
    for (const item of items) {
      const { rows } = await query(
        `INSERT INTO request_items (
            purchase_request_id, item_name, item_description,
            technical_specifications, item_type, quantity, estimated_cost,
            specification_reference, drawing_reference, existing_quantity
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          purchaseRequestId,
          item.itemName,
          item.itemDescription || null,
          item.technicalSpecifications,
          item.itemType,
          item.quantity,
          item.estimatedCost,
          item.specificationReference || null,
          item.drawingReference || null,
          item.existingQuantity || 0,
        ]
      );
      insertedItems.push(rows[0]);
    }
    return insertedItems;
  },

  async getItemsByRequestId(purchaseRequestId) {
    const { rows } = await query(
      `SELECT * FROM request_items WHERE purchase_request_id = $1 ORDER BY id ASC`,
      [purchaseRequestId],
    );
    return rows;
  },

  async addAttachments(purchaseRequestId, itemIndex, uploadedBy, files) {
    const saved = [];
    for (const file of files) {
      const { rows } = await query(
        `INSERT INTO request_attachments (
            purchase_request_id, item_index, file_path, stored_name,
            original_name, file_type, file_size, uploaded_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, purchase_request_id, item_index, original_name,
                   file_type, file_size, uploaded_by, uploaded_at`,
        [
          purchaseRequestId,
          itemIndex,
          file.path,
          file.filename,
          file.originalname,
          file.mimetype,
          file.size,
          uploadedBy,
        ]
      );
      saved.push(rows[0]);
    }
    return saved;
  },

  async getAttachmentsByRequestId(purchaseRequestId) {
    const { rows } = await query(
      `SELECT ra.id, ra.purchase_request_id, ra.item_index, ra.original_name,
              ra.file_type, ra.file_size, ra.uploaded_by, ra.uploaded_at,
              u.full_name AS uploaded_by_name
       FROM request_attachments ra
       LEFT JOIN users u ON u.id = ra.uploaded_by
       WHERE ra.purchase_request_id = $1
         AND ra.deleted_at IS NULL
       ORDER BY ra.item_index NULLS FIRST, ra.id ASC`,
      [purchaseRequestId],
    );
    return rows;
  },

  async getAttachmentById(attachmentId) {
    const { rows } = await query(
      `SELECT ra.*, pr.requester_id
       FROM request_attachments ra
       JOIN purchase_requests pr ON pr.id = ra.purchase_request_id
       WHERE ra.id = $1
         AND ra.deleted_at IS NULL`,
      [attachmentId],
    );
    return rows[0] || null;
  },

  async deleteAttachment(attachmentId, userId = null) {
    const { rows } = await query(
      `UPDATE request_attachments
       SET deleted_at = NOW(), deleted_by = $2
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [attachmentId, userId],
    );
    return rows[0] || null;
  },

  async updateRequestId(id, requestId) {
    const { rows } = await query(
      `UPDATE purchase_requests
       SET request_id = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, requestId],
    );
    return rows[0];
  },

  async listByRequesterId(requesterId) {
    const { rows } = await query(
      `SELECT
         pr.*,
         u.full_name AS specification_checker_name,
u.role AS specification_checker_role,
         (SELECT COUNT(*) FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS item_count,
         (
           SELECT a.approver_role
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.is_active = TRUE
             AND a.decision = 'PENDING'
           ORDER BY a.approval_order ASC
           LIMIT 1
         ) AS active_approver_role,
         (
           SELECT a.approver_role
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.decision = 'REJECTED'
           ORDER BY a.decided_at DESC
           LIMIT 1
         ) AS rejected_by_role,
         (
           SELECT a.approver_role
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.decision = 'CLARIFICATION_REQUESTED'
           ORDER BY a.decided_at DESC
           LIMIT 1
         ) AS clarification_by_role
       FROM purchase_requests pr
       LEFT JOIN users u ON pr.specification_checker_id = u.id
       WHERE pr.requester_id = $1
       ORDER BY pr.created_at DESC`,
      [requesterId],
    );
    return rows;
  },

  async listAssignedForSpecificationChecker(checkerId) {
    const { rows } = await query(
      `SELECT pr.*,
              u.full_name AS requested_by_name,
              (SELECT COUNT(*) FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS item_count,
              (SELECT json_agg(json_build_object(
                  'id', ri.id,
                  'item_name', ri.item_name,
                  'estimated_cost', ri.estimated_cost
              ) ORDER BY ri.id)
               FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS items
       FROM purchase_requests pr
       LEFT JOIN users u ON pr.requester_id = u.id
       WHERE pr.specification_checker_id IN (
         SELECT id FROM users
         WHERE role = (SELECT role FROM users WHERE id = $1)
       )
       AND pr.status IN ('SPEC_REVIEW_PENDING', 'SPEC_REWORK_REQUESTED')
       ORDER BY pr.updated_at DESC`,
      [checkerId],
    );
    return rows;
  },

  async findById(id) {
    const { rows } = await query(
      `SELECT pr.*,
              u.full_name AS requested_by_name,
              json_agg(
                json_build_object(
                  'id', ri.id,
                  'item_name', ri.item_name,
                  'item_description', ri.item_description,
                  'technical_specifications', ri.technical_specifications,
                  'item_type', ri.item_type,
                  'quantity', ri.quantity,
                  'estimated_cost', ri.estimated_cost,
                  'specification_reference', ri.specification_reference,
                  'drawing_reference', ri.drawing_reference,
                  'existing_quantity', ri.existing_quantity
                ) ORDER BY ri.id
              ) FILTER (WHERE ri.id IS NOT NULL) AS items
       FROM purchase_requests pr
       LEFT JOIN request_items ri ON ri.purchase_request_id = pr.id
       LEFT JOIN users u ON pr.requester_id = u.id
       WHERE pr.id = $1
       GROUP BY pr.id, u.full_name`,
      [id],
    );
    return rows[0] || null;
  },

  async findByRequestNumber(requestId) {
    const { rows } = await query(
      "SELECT * FROM purchase_requests WHERE request_id = $1",
      [requestId],
    );
    return rows[0] || null;
  },

  async assignSpecificationChecker(id, checkerId, status) {
    const { rows } = await query(
      `UPDATE purchase_requests
       SET specification_checker_id = $2, status = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, checkerId, status],
    );
    return rows[0];
  },

  async updateSpecificationReviewResult(id, checkedSpecifications, status) {
    const { rows } = await query(
      `UPDATE purchase_requests
       SET checked_specifications = $2, status = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, checkedSpecifications, status],
    );
    return rows[0];
  },

  async updateStatus(id, status) {
    const { rows } = await query(
      `UPDATE purchase_requests
       SET status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, status],
    );
    return rows[0];
  },

  async listForApprovals() {
    const { rows } = await query(
      `SELECT * FROM purchase_requests
       WHERE status IN ('APPROVAL_PENDING', 'CLARIFICATION_REQUESTED')
       ORDER BY updated_at DESC`,
    );
    return rows;
  },

  async getProcurementProgress(requestId) {
    const { rows } = await query(
      `SELECT
         job_row.id AS job_id,
         job_row.job_number,
         job_row.procurement_method AS job_method,
         job_row.created_at AS job_created_at,
         job_row.assigned_clerk_id,
         clerk_u.full_name AS clerk_name,
         (job_row.winner_supplier_id IS NOT NULL) AS winner_selected,
         (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = job_row.id)::int AS suppliers_invited,
         (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = job_row.id AND js.quotation_received = true)::int AS quotes_received,
         EXISTS(SELECT 1 FROM supplier_item_prices sip WHERE sip.job_id = job_row.id) AS price_schedule_ready,
         tec_row.tec_decision_status AS tec_status,
         tec_row.schedule_sent_at AS tec_sent_at,
         tec_row.decided_at AS tec_decided_at,
         committee_row.committee_type,
         committee_row.status AS committee_status,
         committee_row.decision AS committee_decision,
         committee_row.decided_at AS committee_decided_at,
         COALESCE(po_row.po_count, 0)::int AS po_count,
         COALESCE(po_row.po_accepted_count, 0)::int AS po_accepted_count,
         po_row.first_created_at AS po_created_at,
         COALESCE(delivery_row.delivery_count, 0)::int AS delivery_count,
         COALESCE(delivery_row.delivery_accepted_count, 0)::int AS delivery_accepted_count
       FROM purchase_requests pr
       LEFT JOIN LATERAL (
         SELECT j.id, j.job_number, j.procurement_method, j.created_at,
                j.assigned_clerk_id, j.winner_supplier_id
         FROM jobs j
         WHERE j.purchase_request_id = pr.id
            OR j.id IN (SELECT ji.job_id FROM job_items ji WHERE ji.purchase_request_id = pr.id)
         ORDER BY j.created_at DESC
         LIMIT 1
       ) job_row ON TRUE
       LEFT JOIN users clerk_u ON clerk_u.id = job_row.assigned_clerk_id
       LEFT JOIN LATERAL (
         SELECT ts.id AS schedule_id, ts.tec_decision_status, ts.schedule_sent_at, ts.decided_at
         FROM tec_schedules ts
         WHERE ts.job_id = job_row.id
         LIMIT 1
       ) tec_row ON TRUE
       LEFT JOIN LATERAL (
         SELECT ca.committee_type, ca.status, ca.decision, ca.decided_at
         FROM committee_reports cr
         JOIN committee_approvals ca ON ca.committee_report_id = cr.id
         WHERE cr.tec_schedule_id = tec_row.schedule_id
         ORDER BY ca.created_at DESC
         LIMIT 1
       ) committee_row ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS po_count,
                COUNT(*) FILTER (WHERE po.status = 'ACCEPTED') AS po_accepted_count,
                MIN(po.created_at) AS first_created_at
         FROM purchase_orders po
         WHERE po.job_id = job_row.id
       ) po_row ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS delivery_count,
                COUNT(*) FILTER (WHERE dc.status = 'ACCEPTED') AS delivery_accepted_count
         FROM delivery_confirmations dc
         WHERE dc.job_id = job_row.id
       ) delivery_row ON TRUE
       WHERE pr.id = $1`,
      [requestId],
    );
    return rows[0] || null;
  },

  async getItemProgress(requestId) {
    const { rows } = await query(
      `SELECT ri.id AS item_id, ri.item_name, ri.quantity, ri.estimated_cost,
              j.id AS job_id, j.job_number, j.status AS job_status, j.procurement_method,
              j.created_at AS job_created_at, clerk.full_name AS clerk_name,
              (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = j.id)::int AS suppliers_invited,
              (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = j.id AND js.quotation_received)::int AS quotes_received,
              ts.tec_decision_status AS tec_status, ts.schedule_sent_at AS tec_sent_at, ts.decided_at AS tec_decided_at,
              ca.decision AS committee_decision, ca.status AS committee_status, ca.committee_type, ca.decided_at AS committee_decided_at,
              (SELECT COUNT(*) FROM purchase_orders po WHERE po.job_id = j.id)::int AS po_count,
              (SELECT COUNT(*) FROM purchase_orders po WHERE po.job_id = j.id AND po.status = 'ACCEPTED')::int AS po_accepted,
              item_po.po_number AS item_po_number, item_po.status AS item_po_status,
              item_po.supplier_name AS item_supplier, item_po.created_at AS item_po_date,
              item_po.line_total AS item_po_amount
         FROM request_items ri
         LEFT JOIN job_items ji ON ji.request_item_id = ri.id
         LEFT JOIN jobs j ON j.id = ji.job_id
         LEFT JOIN users clerk ON clerk.id = j.assigned_clerk_id
         LEFT JOIN LATERAL (
           SELECT t.id, t.tec_decision_status, t.schedule_sent_at, t.decided_at
             FROM tec_schedules t WHERE t.job_id = j.id ORDER BY t.id DESC LIMIT 1
         ) ts ON TRUE
         LEFT JOIN LATERAL (
           SELECT a.decision, a.status, a.committee_type, a.decided_at
             FROM committee_reports cr JOIN committee_approvals a ON a.committee_report_id = cr.id
            WHERE cr.tec_schedule_id = ts.id ORDER BY a.created_at DESC LIMIT 1
         ) ca ON TRUE
         LEFT JOIN LATERAL (
           SELECT po.po_number, po.status, po.supplier_name, po.created_at,
                  (SELECT SUM((line->>'totalPrice')::numeric)
                     FROM jsonb_array_elements(po.items::jsonb) line
                    WHERE (line->>'requestItemId')::bigint = ri.id) AS line_total
             FROM purchase_orders po
            WHERE po.job_id = j.id
              AND EXISTS (SELECT 1 FROM jsonb_array_elements(po.items::jsonb) line
                           WHERE (line->>'requestItemId')::bigint = ri.id)
            LIMIT 1
         ) item_po ON TRUE
        WHERE ri.purchase_request_id = $1
        ORDER BY ri.id`,
      [requestId],
    );
    return rows;
  },

  async listApprovedWithoutJobs() {
    const { rows } = await query(
      `SELECT pr.*,
              u.full_name AS requester_name,
              json_agg(
                json_build_object(
                  'id', ri.id,
                  'item_index', (SELECT COUNT(*) FROM request_items r2
                                  WHERE r2.purchase_request_id = pr.id AND r2.id < ri.id),
                  'item_name', ri.item_name,
                  'item_description', ri.item_description,
                  'technical_specifications', ri.technical_specifications,
                  'estimated_cost', ri.estimated_cost,
                  'quantity', ri.quantity,
                  'item_type', ri.item_type,
                  'specification_reference', ri.specification_reference,
                  'drawing_reference', ri.drawing_reference
                ) ORDER BY ri.id
              ) FILTER (WHERE ri.id IS NOT NULL) AS items,
              (SELECT COUNT(*) FROM request_items r3 WHERE r3.purchase_request_id = pr.id)::int AS items_total,
              (SELECT COUNT(*) FROM job_items ji2 WHERE ji2.purchase_request_id = pr.id)::int AS items_in_jobs,
              (SELECT COALESCE(json_agg(DISTINCT j2.job_number), '[]')
                 FROM job_items ji3 JOIN jobs j2 ON j2.id = ji3.job_id
                WHERE ji3.purchase_request_id = pr.id) AS existing_jobs
       FROM purchase_requests pr
       JOIN users u ON u.id = pr.requester_id
       JOIN request_items ri ON ri.purchase_request_id = pr.id
       WHERE pr.status IN ('APPROVED', 'PROCUREMENT_STARTED')
         AND COALESCE(pr.procurement_method, 'STANDARD') <> 'URGENT_SQ'
         AND NOT EXISTS (SELECT 1 FROM job_items ji WHERE ji.request_item_id = ri.id)
       GROUP BY pr.id, u.full_name
       ORDER BY pr.updated_at DESC`,
    );
    return rows;
  },

  async updateRequestFields(id, payload) {
    const { rows } = await query(
      `UPDATE purchase_requests
       SET funding_source = $2,
           department = $3,
           required_date = $4,
           justification = $5,
           status = $6,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        payload.fundingSource,
        payload.department,
        payload.requiredDate,
        payload.justification,
        payload.status,
      ],
    );
    return rows[0];
  },

  async deleteItemsByRequestId(purchaseRequestId) {
    await query(
      `DELETE FROM request_items WHERE purchase_request_id = $1`,
      [purchaseRequestId],
    );
  },
  async countByRequestIdPrefix(prefix, excludeId = null) {
    const { rows } = await query(
      `SELECT COUNT(*) AS count
       FROM purchase_requests
       WHERE request_id LIKE $1 || '%'
         AND ($2::int IS NULL OR id != $2)`,
      [prefix, excludeId],
    );
    return parseInt(rows[0].count, 10) || 0;
  },

  async countByFacultyDepartment(facultyCode, departmentCode, excludeId = null) {
    const { rows } = await query(
      `SELECT COUNT(*) AS count
       FROM purchase_requests
       WHERE faculty = $1
         AND department IS NOT DISTINCT FROM $2
         AND request_id IS NOT NULL
         AND ($3::int IS NULL OR id != $3)`,
      [facultyCode, departmentCode, excludeId],
    );
    return parseInt(rows[0].count, 10) || 0;
  },
  async listAllForVC(facultyCode = null, requesterId = null, departmentIds = []) {
    const params = [];
    const conditions = [];
    if (facultyCode) {
      params.push(facultyCode);
      conditions.push(`pr.faculty = $${params.length}`);
    }
    if (requesterId) {
      params.push(requesterId);
      conditions.push(`pr.requester_id = $${params.length}`);
    }
    if (departmentIds && departmentIds.length > 0) {
      params.push(departmentIds);
      conditions.push(`pr.department = ANY($${params.length}::text[])`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await query(
      `SELECT
         pr.id,
         pr.request_id,
         pr.requester_id,
         pr.faculty,
         pr.department,
         pr.status,
         pr.estimated_cost,
         pr.procurement_method,
         pr.urgency_justification,
         pr.created_at,
         pr.updated_at,
         u.full_name AS requester_name,
         checker_u.full_name AS specification_checker_name,
         checker_u.role      AS specification_checker_role,
         u.role      AS requester_role,
         EXTRACT(EPOCH FROM (NOW() - pr.created_at)) / 86400 AS waiting_days,

         (SELECT sr.created_at FROM specification_reviews sr
          WHERE sr.purchase_request_id = pr.id
          ORDER BY sr.created_at ASC LIMIT 1) AS spec_review_started_at,

         (SELECT sr.created_at FROM specification_reviews sr
          WHERE sr.purchase_request_id = pr.id
          ORDER BY sr.created_at DESC LIMIT 1) AS spec_review_completed_at,

         (
           SELECT json_agg(
             json_build_object(
               'approver_role',  a.approver_role,
               'decision',       a.decision,
               'approval_order', a.approval_order,
               'is_active',      a.is_active,
               'created_at',     a.created_at,
               'decided_at',     a.decided_at,
               'comments',       a.comments
             ) ORDER BY a.approval_order ASC, a.id ASC
           )
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.approval_order > 0
             AND a.item_type IS NULL
         ) AS approval_stages,

         json_build_object(
           'id',                  job_row.id,
           'job_number',          job_row.job_number,
           'status',              job_row.status,
           'procurement_method',  job_row.procurement_method,
           'created_at',          job_row.created_at,
           'assigned_clerk_id',   job_row.assigned_clerk_id
         ) AS job,

         json_build_object(
           'quotation_called',     COALESCE(quotation_info.quotation_called, false),
           'suppliers_invited',    COALESCE(quotation_info.suppliers_invited, 0),
           'quotes_received',      COALESCE(quotation_info.quotes_received, 0),
           'price_schedule_ready', COALESCE(quotation_info.price_schedule_ready, false),
           'winner_selected',      COALESCE(quotation_info.winner_selected, false)
         ) AS quotation_stage,

         json_build_object(
           'status',     tec_row.tec_decision_status,
           'sent_at',    tec_row.schedule_sent_at,
           'decided_at', tec_row.decided_at
         ) AS tec_stage,

         json_build_object(
           'committee_type', committee_row.committee_type,
           'status',         committee_row.status,
           'decision',       committee_row.decision,
           'decided_at',     committee_row.decided_at
         ) AS committee_stage,

         json_build_object(
           'po_count',          COALESCE(po_row.po_count, 0),
           'po_accepted_count', COALESCE(po_row.po_accepted_count, 0),
           'created_at',        po_row.first_created_at
         ) AS po_stage,

         json_build_object(
           'delivery_count',          COALESCE(delivery_row.delivery_count, 0),
           'delivery_accepted_count', COALESCE(delivery_row.delivery_accepted_count, 0)
         ) AS delivery_stage,

         (
           SELECT json_agg(
             json_build_object(
               'id',             ri.id,
               'item_name',      ri.item_name,
               'estimated_cost', ri.estimated_cost,
               'item_type',      ri.item_type,
               'quantity',       ri.quantity
             ) ORDER BY ri.id
           )
           FROM request_items ri
           WHERE ri.purchase_request_id = pr.id
         ) AS items

       FROM purchase_requests pr
       LEFT JOIN users u ON u.id = pr.requester_id
       LEFT JOIN users checker_u ON checker_u.id = pr.specification_checker_id

       LEFT JOIN LATERAL (
         SELECT j.id, j.job_number, j.status, j.procurement_method,
                j.created_at, j.assigned_clerk_id, j.winner_supplier_id
         FROM jobs j
         WHERE j.purchase_request_id = pr.id
            OR j.id IN (SELECT ji.job_id FROM job_items ji WHERE ji.purchase_request_id = pr.id)
         ORDER BY j.created_at DESC
         LIMIT 1
       ) job_row ON TRUE

       LEFT JOIN LATERAL (
         SELECT
           EXISTS(SELECT 1 FROM job_suppliers js WHERE js.job_id = job_row.id) AS quotation_called,
           (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = job_row.id) AS suppliers_invited,
           (SELECT COUNT(*) FROM job_suppliers js WHERE js.job_id = job_row.id AND js.quotation_received = true) AS quotes_received,
           EXISTS(SELECT 1 FROM supplier_item_prices sip WHERE sip.job_id = job_row.id) AS price_schedule_ready,
           (job_row.winner_supplier_id IS NOT NULL) AS winner_selected
       ) quotation_info ON TRUE

       LEFT JOIN LATERAL (
         SELECT ts.id AS schedule_id, ts.tec_decision_status, ts.schedule_sent_at, ts.decided_at
         FROM tec_schedules ts
         WHERE ts.job_id = job_row.id
         LIMIT 1
       ) tec_row ON TRUE

       LEFT JOIN LATERAL (
         SELECT ca.committee_type, ca.status, ca.decision, ca.decided_at
         FROM committee_reports cr
         JOIN committee_approvals ca ON ca.committee_report_id = cr.id
         WHERE cr.tec_schedule_id = tec_row.schedule_id
         ORDER BY ca.created_at DESC
         LIMIT 1
       ) committee_row ON TRUE

       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS po_count,
                COUNT(*) FILTER (WHERE po.status = 'ACCEPTED') AS po_accepted_count,
                MIN(po.created_at) AS first_created_at
         FROM purchase_orders po
         WHERE po.job_id = job_row.id
       ) po_row ON TRUE

       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS delivery_count,
                COUNT(*) FILTER (WHERE dc.status = 'ACCEPTED') AS delivery_accepted_count
         FROM delivery_confirmations dc
         WHERE dc.job_id = job_row.id
       ) delivery_row ON TRUE

       ${whereClause}
       ORDER BY pr.faculty ASC, pr.created_at DESC`,
      params
    );
    return rows;
  },
  
};