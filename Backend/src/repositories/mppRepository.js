import { query } from "../config/db.js";

export const mppRepository = {
  async getAllocation() {
    const { rows } = await query(`SELECT * FROM mpp_allocation ORDER BY id DESC LIMIT 1`);
    return rows[0] || null;
  },

  async setAllocation(totalAmount, userId) {
    const { rows } = await query(
      `INSERT INTO mpp_allocation (total_amount, updated_by) VALUES ($1, $2) RETURNING *`,
      [totalAmount, userId]
    );
    return rows[0];
  },

  // Counts spend generically: whoever the FIRST approver in the chain is
  // (Dean today, could be renamed/changed later) — no role name hardcoded.
  async getApprovedMppSpent() {
    const { rows } = await query(
      `SELECT COALESCE(SUM(pr.estimated_cost), 0) AS spent
       FROM purchase_requests pr
       WHERE pr.funding_source = 'MPP'
         AND EXISTS (
           SELECT 1 FROM approvals a
           WHERE a.purchase_request_id = pr.id
             AND a.decision = 'APPROVED'
             AND a.approval_order = (
               SELECT MIN(approval_order) FROM approvals WHERE purchase_request_id = pr.id
             )
         )`
    );
    return parseFloat(rows[0].spent);
  },
};