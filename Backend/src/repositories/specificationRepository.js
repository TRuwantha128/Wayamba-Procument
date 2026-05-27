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
};