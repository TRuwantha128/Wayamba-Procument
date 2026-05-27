import { query } from "../config/db.js";

  export const approvalRepository = {
    async ensureApprovalSlots(purchaseRequestId, approvers) {
      for (const approver of approvers) {
        await query(
          `INSERT INTO approvals (purchase_request_id, approver_id, approver_role, decision, is_active, approval_order)
          VALUES ($1, $2, $3, 'PENDING', FALSE, 0)
          ON CONFLICT (purchase_request_id, approver_id) 
          DO UPDATE SET decision = 'PENDING', is_active = FALSE, approval_order = 0`,
          [purchaseRequestId, approver.id, approver.role],
        );
      }
    },

    async activateFirstApprover(purchaseRequestId) {
      const { rows } = await query(
        `UPDATE approvals
        SET is_active = TRUE, approval_order = 1
        WHERE purchase_request_id = $1 
          AND approver_role = 'DEAN'
          AND decision = 'PENDING'
        RETURNING *`,
        [purchaseRequestId],
      );
      return rows[0] || null;
    },

    async selectApprovers(purchaseRequestId, selectedApproverIds, notes) {
      const { rows } = await query(
        `UPDATE purchase_requests
        SET selected_approver_ids = $2::jsonb, approver_selection_notes = $3, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
        [purchaseRequestId, JSON.stringify(selectedApproverIds), notes || null],
      );
      return rows[0];
    },

    async activateApprovers(purchaseRequestId, allUserIds, roleOrder) {
      if (!allUserIds || allUserIds.length === 0) {
        await query(
          `UPDATE approvals
          SET is_active = FALSE
          WHERE purchase_request_id = $1 AND approver_role != 'DEAN'`,
          [purchaseRequestId],
        );
        return [];
      }

      await query(
        `UPDATE approvals
        SET is_active = FALSE, approval_order = 0
        WHERE purchase_request_id = $1 AND approver_role != 'DEAN'`,
        [purchaseRequestId],
      );

      const firstRole = roleOrder ? roleOrder[0] : null;

      const activeApprovers = [];
      for (let i = 0; i < allUserIds.length; i++) {
        const roleRes = await query(
          `SELECT approver_role FROM approvals WHERE purchase_request_id = $1 AND approver_id = $2`,
          [purchaseRequestId, allUserIds[i]],
        );
        const role = roleRes.rows[0]?.approver_role;
        const roleIdx = roleOrder ? roleOrder.indexOf(role) : 0;
        const order = roleIdx + 2;
        const isActive = firstRole ? role === firstRole : i === 0;

        const { rows } = await query(
          `UPDATE approvals
          SET is_active = $3,
              approval_order = $4,
              decision = 'PENDING'
          WHERE purchase_request_id = $1 AND approver_id = $2
          RETURNING *`,
          [purchaseRequestId, allUserIds[i], isActive, order],
        );
        if (rows[0]) activeApprovers.push(rows[0]);
      }
      return activeApprovers;
    },

    async getNextActiveApprover(purchaseRequestId) {
      const { rows } = await query(
        `SELECT a.*, u.full_name, u.email
        FROM approvals a
        JOIN users u ON a.approver_id = u.id
        WHERE a.purchase_request_id = $1 
          AND a.decision = 'PENDING'
          AND a.is_active = TRUE
        ORDER BY a.approval_order ASC
        LIMIT 1`,
        [purchaseRequestId],
      );
      return rows[0] || null;
    },

    async activateNextApprover(purchaseRequestId) {
      const nextRoleRes = await query(
        `SELECT MIN(approval_order) AS next_order
        FROM approvals
        WHERE purchase_request_id = $1
          AND decision = 'PENDING'
          AND is_active = FALSE
          AND approval_order > 0`,
        [purchaseRequestId],
      );

      const nextOrder = nextRoleRes.rows[0]?.next_order;
      if (!nextOrder) return null;

      await query(
        `UPDATE approvals
        SET is_active = TRUE
        WHERE purchase_request_id = $1
          AND approval_order = $2
          AND decision = 'PENDING'`,
        [purchaseRequestId, nextOrder],
      );

      const { rows } = await query(
        `SELECT a.*, u.full_name, u.email
        FROM approvals a
        JOIN users u ON a.approver_id = u.id
        WHERE a.purchase_request_id = $1
          AND a.approval_order = $2
          AND a.is_active = TRUE
        LIMIT 1`,
        [purchaseRequestId, nextOrder],
      );

      return rows[0] || null;
    },

    async decide({ purchaseRequestId, approverId, decision, comments }) {
      const approverRes = await query(
        `SELECT approver_role, approval_order FROM approvals
        WHERE purchase_request_id = $1 AND approver_id = $2 AND is_active = TRUE`,
        [purchaseRequestId, approverId],
      );

      if (!approverRes.rows[0]) return null;

      const { approver_role, approval_order } = approverRes.rows[0];

      if (decision === "APPROVED") {
        await query(
          `UPDATE approvals
          SET decision = $2, comments = $3, decided_at = NOW(), is_active = FALSE
          WHERE purchase_request_id = $1 AND approver_role = $4 AND is_active = TRUE`,
          [purchaseRequestId, decision, comments || null, approver_role],
        );
      } else {
        await query(
          `UPDATE approvals
          SET decision = $2, comments = $3, decided_at = NOW(), is_active = FALSE
          WHERE purchase_request_id = $1 AND approver_id = $4 AND is_active = TRUE`,
          [purchaseRequestId, decision, comments || null, approverId],
        );
      }

      const { rows } = await query(
        `SELECT * FROM approvals
        WHERE purchase_request_id = $1 AND approver_id = $2
        ORDER BY id DESC LIMIT 1`,
        [purchaseRequestId, approverId],
      );
      return rows[0] || null;
    },

    async listByRequest(purchaseRequestId) {
      const { rows } = await query(
        `SELECT a.*, u.full_name
        FROM approvals a
        JOIN users u ON a.approver_id = u.id
        WHERE purchase_request_id = $1
        ORDER BY a.approval_order ASC, a.id ASC`,
        [purchaseRequestId],
      );
      return rows;
    },

    async getApprovalSummary(purchaseRequestId) {
      const { rows } = await query(
        `SELECT
          COUNT(*) FILTER (WHERE decision = 'APPROVED') AS approved_count,
          COUNT(*) FILTER (WHERE decision = 'REJECTED') AS rejected_count,
          COUNT(*) FILTER (WHERE decision = 'CLARIFICATION_REQUESTED') AS clarification_count,
          COUNT(*) FILTER (WHERE decision = 'PENDING') AS pending_count,
          COUNT(*) AS total_count
        FROM approvals
        WHERE purchase_request_id = $1 AND is_active = TRUE`,
        [purchaseRequestId],
      );
      return rows[0];
    },

    async listPendingByApprover(approverId) {
      const { rows } = await query(
        `SELECT pr.*,
                COALESCE(
                  (
                    SELECT json_agg(
                      json_build_object(
                        'item_name', ri.item_name,
                        'item_description', ri.item_description,
                        'technical_specifications', ri.technical_specifications,
                        'quantity', ri.quantity,
                        'estimated_cost', ri.estimated_cost,
                        'item_type', ri.item_type
                      ) ORDER BY ri.id ASC
                    )
                    FROM request_items ri
                    WHERE ri.purchase_request_id = pr.id
                  ),
                  '[]'::json
                ) AS items,
                COALESCE(
                  (
                    SELECT SUM(ri.estimated_cost)
                    FROM request_items ri
                    WHERE ri.purchase_request_id = pr.id
                  ),
                  pr.estimated_cost
                ) AS total_amount
        FROM approvals a
        JOIN purchase_requests pr ON pr.id = a.purchase_request_id
        WHERE a.approver_id = $1 
          AND a.is_active = TRUE
          AND a.decision = 'PENDING'
          AND pr.status IN ('APPROVAL_PENDING', 'CLARIFICATION_REQUESTED')
        ORDER BY pr.updated_at DESC`,
        [approverId],
      );
      return rows;
    },

    async getRejectionReason(purchaseRequestId) {
      const { rows } = await query(
        `SELECT a.comments, a.decided_at, u.full_name AS approver_name, a.decision
        FROM approvals a
        JOIN users u ON a.approver_id = u.id
        WHERE a.purchase_request_id = $1
          AND a.decision IN ('REJECTED', 'CLARIFICATION_REQUESTED')
        ORDER BY a.decided_at DESC
        LIMIT 1`,
        [purchaseRequestId],
      );
      return rows[0] || null;
    },

    async resetClarificationDecision(purchaseRequestId) {
      await query(
        `UPDATE approvals 
        SET decision = 'PENDING', is_active = TRUE
        WHERE purchase_request_id = $1 
          AND decision = 'CLARIFICATION_REQUESTED'`,
        [purchaseRequestId],
      );
    },

    async getSelectedApprovers(purchaseRequestId) {
      const { rows } = await query(
        `SELECT selected_approver_ids, approver_selection_notes
        FROM purchase_requests
        WHERE id = $1`,
        [purchaseRequestId],
      );
      return rows[0] || null;
    },
  };