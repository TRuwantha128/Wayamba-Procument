import { query } from "../config/db.js";

export const specificationRepository = {
  async createReview({
    purchaseRequestId,
    checkerId,
    reviewedSpecifications,
    reviewNotes,
    decision,
  }) {
    const { rows } = await query(
      `INSERT INTO specification_reviews (
          purchase_request_id, checker_id, reviewed_specifications, review_notes, decision
       ) VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        purchaseRequestId,
        checkerId,
        reviewedSpecifications,
        reviewNotes || null,
        decision,
      ],
    );
    return rows[0];
  },

  async listByRequestId(purchaseRequestId) {
    const { rows } = await query(
      `SELECT sr.*, u.full_name AS checker_name
       FROM specification_reviews sr
       JOIN users u ON sr.checker_id = u.id
       WHERE purchase_request_id = $1
       ORDER BY created_at DESC`,
      [purchaseRequestId],
    );
    return rows;
  },

  async createFeedback({
    purchaseRequestId,
    checkerId,
    feedbackNotes,
    requestedChanges,
  }) {
    const { rows } = await query(
      `INSERT INTO specification_feedback (
          purchase_request_id, checker_id, feedback_notes, requested_changes, feedback_status
       ) VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING *`,
      [
        purchaseRequestId,
        checkerId,
        feedbackNotes || null,
        JSON.stringify(requestedChanges || {}),
        "PENDING",
      ],
    );
    return rows[0];
  },

  async getFeedbackByRequestId(purchaseRequestId) {
    const { rows } = await query(
      `SELECT sf.*, u.full_name AS checker_name
       FROM specification_feedback sf
       LEFT JOIN users u ON sf.checker_id = u.id
       WHERE purchase_request_id = $1 AND feedback_status = 'PENDING'
       ORDER BY created_at DESC
       LIMIT 1`,
      [purchaseRequestId],
    );
    return rows[0] || null;
  },

  async updateFeedbackStatus(feedbackId, status) {
    const { rows } = await query(
      `UPDATE specification_feedback
       SET feedback_status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [feedbackId, status],
    );
    return rows[0];
  },

  async getFeedbackHistory(purchaseRequestId) {
    const { rows } = await query(
      `SELECT sf.*, u.full_name AS checker_name
       FROM specification_feedback sf
       LEFT JOIN users u ON sf.checker_id = u.id
       WHERE purchase_request_id = $1
       ORDER BY created_at DESC`,
      [purchaseRequestId],
    );
    return rows;
  },
  async listHistoryByChecker(checkerId) {
  const { rows } = await query(
    `SELECT
       'SPEC_FEEDBACK' AS source_type,
       sf.id AS record_id,
       sf.feedback_status AS decision,
       sf.feedback_notes AS comments,
       sf.created_at AS decided_at,
       pr.id AS request_id_num,
       pr.request_id,
       pr.item_name,
       pr.department,
       pr.estimated_cost,
       pr.procurement_method
     FROM specification_feedback sf
     JOIN purchase_requests pr ON pr.id = sf.purchase_request_id
     WHERE sf.checker_id = $1

    UNION ALL

     SELECT
       'SPEC_APPROVED' AS source_type,
       pr.id AS record_id,
       'APPROVED' AS decision,
       NULL AS comments,
       pr.updated_at AS decided_at,
       pr.id AS request_id_num,
       pr.request_id,
       pr.item_name,
       pr.department,
       pr.estimated_cost,
       pr.procurement_method
     FROM purchase_requests pr
     WHERE pr.specification_checker_id = $1
       AND pr.status NOT IN ('SPEC_REVIEW_PENDING', 'SPEC_REWORK_REQUESTED')
       AND NOT EXISTS (
         SELECT 1 FROM specification_feedback sf2
         WHERE sf2.purchase_request_id = pr.id AND sf2.checker_id = $1
       )

     ORDER BY decided_at DESC NULLS LAST`,
    [checkerId]
  );
  return rows;
},
};