import { query } from "../config/db.js";

export const requestRepository = {
  async create(payload) {
    const { rows } = await query(
      `INSERT INTO purchase_requests (
          request_id, requester_id, item_name, item_description, technical_specifications,
          item_type, quantity, estimated_cost, funding_source, justification,
          faculty, department, required_date, attachments, status
       ) VALUES (
          NULL, $1, $2, $3, $4,
          $5, $6, $7, $8, $9,
          $10, $11, $12, $13::jsonb, $14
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
            technical_specifications, item_type, quantity, estimated_cost
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          purchaseRequestId,
          item.itemName,
          item.itemDescription || null,
          item.technicalSpecifications,
          item.itemType,
          item.quantity,
          item.estimatedCost,
        ],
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
         (SELECT COUNT(*) FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS item_count,
         -- Active approver (who is next to approve)
         (
           SELECT a.approver_role
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.is_active = TRUE
             AND a.decision = 'PENDING'
           ORDER BY a.approval_order ASC
           LIMIT 1
         ) AS active_approver_role,
         -- Who rejected (if rejected)
         (
           SELECT a.approver_role
           FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.decision = 'REJECTED'
           ORDER BY a.decided_at DESC
           LIMIT 1
         ) AS rejected_by_role,
         -- Who requested clarification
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
                  'estimated_cost', ri.estimated_cost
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

  async listApprovedWithoutJobs() {
    const { rows } = await query(
      `SELECT pr.*,
              json_agg(
                json_build_object(
                  'id', ri.id,
                  'item_name', ri.item_name,
                  'estimated_cost', ri.estimated_cost,
                  'quantity', ri.quantity,
                  'item_type', ri.item_type
                ) ORDER BY ri.id
              ) FILTER (WHERE ri.id IS NOT NULL) AS items
       FROM purchase_requests pr
       LEFT JOIN request_items ri ON ri.purchase_request_id = pr.id
       LEFT JOIN jobs j ON j.purchase_request_id = pr.id
       WHERE pr.status = 'APPROVED' AND j.id IS NULL
       GROUP BY pr.id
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
};