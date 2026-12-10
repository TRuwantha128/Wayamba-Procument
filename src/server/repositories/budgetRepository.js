import { query, pool } from "../config/db.js";

const BUDGET_FIGURES = `
  SELECT b.id, b.year_id, b.funding_source, b.holder_user_id, b.parent_budget_id,
         b.amount, b.note, b.created_at, b.updated_at,
         u.full_name AS holder_name, u.email AS holder_email, u.role AS holder_role,
         u.faculty AS holder_faculty, u.department AS holder_department,
         COALESCE((SELECT SUM(c.amount) FROM fund_budgets c WHERE c.parent_budget_id = b.id), 0) AS sub_allocated,
         COALESCE((SELECT SUM((CASE WHEN bc.actual_amount IS NULL THEN bc.estimated_amount ELSE COALESCE(bc.pending_estimate, 0) END))
                     FROM fund_budget_commitments bc
                     JOIN purchase_requests pr ON pr.id = bc.purchase_request_id
                    WHERE bc.budget_id = b.id AND pr.status <> 'REJECTED'), 0) AS reserved,
         COALESCE((SELECT SUM(bc.actual_amount)
                     FROM fund_budget_commitments bc
                    WHERE bc.budget_id = b.id AND bc.actual_amount IS NOT NULL), 0) AS spent,
         (SELECT COUNT(*) FROM fund_budget_commitments bc WHERE bc.budget_id = b.id)::int AS request_count
  FROM fund_budgets b
  JOIN users u ON u.id = b.holder_user_id`;

export const budgetRepository = {
  async getActiveYear() {
    const { rows } = await query(`SELECT * FROM fund_budget_years WHERE status = 'active' ORDER BY id DESC LIMIT 1`);
    return rows[0] || null;
  },

  async getYear(id) {
    const { rows } = await query(`SELECT * FROM fund_budget_years WHERE id = $1`, [id]);
    return rows[0] || null;
  },

  async listYears() {
    const { rows } = await query(
      `SELECT y.*, u.full_name AS closed_by_name
         FROM fund_budget_years y
         LEFT JOIN users u ON u.id = y.closed_by
        ORDER BY y.starts_on DESC, y.id DESC`
    );
    return rows;
  },

  async closeYearAndOpenNext({ closeOn, startsOn, label, closedBy, reason }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE fund_budget_years
            SET status = 'closed', ends_on = $1, closed_at = NOW(), closed_by = $2, close_reason = $3
          WHERE status = 'active'`,
        [closeOn, closedBy || null, reason]
      );
      const { rows } = await client.query(
        `INSERT INTO fund_budget_years (label, starts_on, status) VALUES ($1, $2, 'active') RETURNING *`,
        [label, startsOn]
      );
      await client.query("COMMIT");
      return rows[0];
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async getSetting(key) {
    const { rows } = await query(`SELECT setting_value FROM fund_budget_settings WHERE setting_key = $1`, [key]);
    return rows[0]?.setting_value ?? null;
  },

  async setSetting(key, value, userId) {
    await query(
      `INSERT INTO fund_budget_settings (setting_key, setting_value, updated_by, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (setting_key) DO UPDATE
         SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [key, value, userId || null]
    );
  },

  async listBudgets(yearId, fundingSource = null) {
    const params = [yearId];
    let where = `WHERE b.year_id = $1`;
    if (fundingSource) {
      params.push(fundingSource);
      where += ` AND b.funding_source = $2`;
    }
    const { rows } = await query(`${BUDGET_FIGURES} ${where} ORDER BY b.parent_budget_id NULLS FIRST, u.full_name`, params);
    return rows;
  },

  async getBudget(id) {
    const { rows } = await query(`${BUDGET_FIGURES} WHERE b.id = $1`, [id]);
    return rows[0] || null;
  },

  async listMembers(budgetIds) {
    if (!budgetIds.length) return [];
    const { rows } = await query(
      `SELECT m.budget_id, m.user_id, u.full_name, u.email, u.role, u.faculty, u.department
         FROM fund_budget_members m
         JOIN users u ON u.id = m.user_id
        WHERE m.budget_id = ANY($1::bigint[])
        ORDER BY u.full_name`,
      [budgetIds]
    );
    return rows;
  },

  async listMemberUsage(budgetIds) {
    if (!budgetIds.length) return [];
    const { rows } = await query(
      `SELECT bc.budget_id, pr.requester_id AS user_id,
              COALESCE(SUM(CASE WHEN pr.status <> 'REJECTED' THEN (CASE WHEN bc.actual_amount IS NULL THEN bc.estimated_amount ELSE COALESCE(bc.pending_estimate, 0) END) ELSE 0 END), 0) AS reserved,
              COALESCE(SUM(COALESCE(bc.actual_amount, 0)), 0) AS spent,
              COUNT(*)::int AS request_count
         FROM fund_budget_commitments bc
         JOIN purchase_requests pr ON pr.id = bc.purchase_request_id
        WHERE bc.budget_id = ANY($1::bigint[])
        GROUP BY bc.budget_id, pr.requester_id`,
      [budgetIds]
    );
    return rows;
  },

  async findAssignmentsForYear(yearId, fundingSource) {
    const { rows } = await query(
      `SELECT b.id AS budget_id, b.holder_user_id AS user_id, 'holder' AS kind
         FROM fund_budgets b
        WHERE b.year_id = $1 AND b.funding_source = $2
       UNION ALL
       SELECT m.budget_id, m.user_id, 'member' AS kind
         FROM fund_budget_members m
         JOIN fund_budgets b ON b.id = m.budget_id
        WHERE b.year_id = $1 AND b.funding_source = $2`,
      [yearId, fundingSource]
    );
    return rows;
  },

  async findBudgetForUser(yearId, fundingSource, userId) {
    const { rows } = await query(
      `SELECT b.id FROM fund_budgets b
        WHERE b.year_id = $1 AND b.funding_source = $2 AND b.holder_user_id = $3
       UNION ALL
       SELECT b.id FROM fund_budgets b
         JOIN fund_budget_members m ON m.budget_id = b.id
        WHERE b.year_id = $1 AND b.funding_source = $2 AND m.user_id = $3
       LIMIT 1`,
      [yearId, fundingSource, userId]
    );
    return rows[0]?.id || null;
  },

  async listBudgetsTouchingUser(userId) {
    const { rows } = await query(
      `SELECT b.id, b.year_id, 'holder' AS kind FROM fund_budgets b WHERE b.holder_user_id = $1
       UNION
       SELECT b.id, b.year_id, 'member' AS kind
         FROM fund_budgets b JOIN fund_budget_members m ON m.budget_id = b.id
        WHERE m.user_id = $1`,
      [userId]
    );
    return rows;
  },

  async createBudget({ yearId, fundingSource, holderUserId, parentBudgetId, amount, note, userId }) {
    const { rows } = await query(
      `INSERT INTO fund_budgets (year_id, funding_source, holder_user_id, parent_budget_id, amount, note, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING *`,
      [yearId, fundingSource, holderUserId, parentBudgetId || null, amount, note || null, userId]
    );
    return rows[0];
  },

  async updateBudget(id, { parentBudgetId, amount, note, userId }) {
    const { rows } = await query(
      `UPDATE fund_budgets
          SET parent_budget_id = $2, amount = $3, note = $4, updated_by = $5, updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [id, parentBudgetId || null, amount, note || null, userId]
    );
    return rows[0] || null;
  },

  async deleteBudget(id) {
    await query(`DELETE FROM fund_budgets WHERE id = $1`, [id]);
  },

  async replaceMembers(budgetId, userIds) {
    await query(`DELETE FROM fund_budget_members WHERE budget_id = $1`, [budgetId]);
    if (userIds.length) {
      await query(
        `INSERT INTO fund_budget_members (budget_id, user_id)
         SELECT $1, UNNEST($2::bigint[]) ON CONFLICT DO NOTHING`,
        [budgetId, userIds]
      );
    }
  },

  async countChildren(budgetId) {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM fund_budgets WHERE parent_budget_id = $1`, [budgetId]);
    return rows[0].n;
  },

  async sumChildren(parentId, excludeId = null) {
    const { rows } = await query(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM fund_budgets
        WHERE parent_budget_id = $1 AND ($2::bigint IS NULL OR id <> $2)`,
      [parentId, excludeId]
    );
    return parseFloat(rows[0].total);
  },

  async countCommitments(budgetId) {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM fund_budget_commitments WHERE budget_id = $1`, [budgetId]);
    return rows[0].n;
  },

  async listCommitments(budgetIds) {
    if (!budgetIds.length) return [];
    const { rows } = await query(
      `SELECT bc.id, bc.budget_id, bc.purchase_request_id, bc.estimated_amount, bc.actual_amount,
              bc.pending_estimate, bc.over_budget_ack, bc.created_at, bc.spent_at,
              pr.request_id, pr.status, pr.funding_source, pr.requester_id,
              u.full_name AS requester_name, u.email AS requester_email,
              (SELECT string_agg(ri.item_name, ', ' ORDER BY ri.id) FROM request_items ri WHERE ri.purchase_request_id = pr.id) AS items
         FROM fund_budget_commitments bc
         JOIN purchase_requests pr ON pr.id = bc.purchase_request_id
         JOIN users u ON u.id = pr.requester_id
        WHERE bc.budget_id = ANY($1::bigint[])
        ORDER BY bc.created_at DESC`,
      [budgetIds]
    );
    return rows;
  },

  async usageAheadOf(budgetId, commitmentId) {
    const { rows } = await query(
      `SELECT
         COALESCE(SUM(CASE WHEN pr.status <> 'REJECTED' AND bc.id < $2
                           THEN (CASE WHEN bc.actual_amount IS NULL THEN bc.estimated_amount ELSE COALESCE(bc.pending_estimate, 0) END) ELSE 0 END), 0) AS reserved_before,
         COALESCE(SUM(CASE WHEN bc.actual_amount IS NOT NULL AND bc.id <> $2
                           THEN bc.actual_amount ELSE 0 END), 0) AS spent_others
       FROM fund_budget_commitments bc
       JOIN purchase_requests pr ON pr.id = bc.purchase_request_id
       WHERE bc.budget_id = $1`,
      [budgetId, commitmentId]
    );
    return { reservedBefore: parseFloat(rows[0].reserved_before), spentOthers: parseFloat(rows[0].spent_others) };
  },

  async getCommitmentByRequest(requestId) {
    const { rows } = await query(`SELECT * FROM fund_budget_commitments WHERE purchase_request_id = $1`, [requestId]);
    return rows[0] || null;
  },

  async listCommitmentFlags(requestIds) {
    if (!requestIds.length) return [];
    const { rows } = await query(
      `SELECT purchase_request_id, budget_id, estimated_amount, actual_amount, over_budget_ack
         FROM fund_budget_commitments WHERE purchase_request_id = ANY($1::bigint[])`,
      [requestIds]
    );
    return rows;
  },

  async createCommitment({ budgetId, requestId, estimate, overAck }) {
    const { rows } = await query(
      `INSERT INTO fund_budget_commitments (budget_id, purchase_request_id, estimated_amount, over_budget_ack)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (purchase_request_id) DO UPDATE
         SET budget_id = EXCLUDED.budget_id, estimated_amount = EXCLUDED.estimated_amount,
             over_budget_ack = fund_budget_commitments.over_budget_ack OR EXCLUDED.over_budget_ack,
             updated_at = NOW()
       RETURNING *`,
      [budgetId, requestId, estimate, !!overAck]
    );
    return rows[0];
  },

  async updateCommitmentEstimate(requestId, estimate) {
    await query(
      `UPDATE fund_budget_commitments SET estimated_amount = $2, updated_at = NOW() WHERE purchase_request_id = $1`,
      [requestId, estimate]
    );
  },

  async deleteCommitment(requestId) {
    await query(`DELETE FROM fund_budget_commitments WHERE purchase_request_id = $1 AND actual_amount IS NULL`, [requestId]);
  },

  async setCommitmentActual(requestId, amount, pendingEstimate = 0) {
    const { rows } = await query(
      `UPDATE fund_budget_commitments
          SET actual_amount = $2, pending_estimate = $3, spent_at = COALESCE(spent_at, NOW()), updated_at = NOW()
        WHERE purchase_request_id = $1 RETURNING *`,
      [requestId, amount, pendingEstimate]
    );
    return rows[0] || null;
  },

  async getRequestItemsWithJobs(requestId) {
    const { rows } = await query(
      `SELECT ri.id, ri.item_name, ri.estimated_cost, ji.job_id,
              EXISTS (SELECT 1 FROM purchase_orders po WHERE po.job_id = ji.job_id) AS has_po
         FROM request_items ri
         LEFT JOIN job_items ji ON ji.request_item_id = ri.id
        WHERE ri.purchase_request_id = $1
        ORDER BY ri.id`,
      [requestId]
    );
    return rows;
  },

  async getJobItemRows(jobId) {
    const { rows } = await query(
      `SELECT ri.id, ri.purchase_request_id, ri.item_name, ri.estimated_cost
         FROM job_items ji JOIN request_items ri ON ri.id = ji.request_item_id
        WHERE ji.job_id = $1 ORDER BY ri.id`,
      [jobId]
    );
    return rows;
  },

  async requestEstimate(requestId) {
    const { rows } = await query(
      `SELECT COALESCE(SUM(estimated_cost), 0) AS total FROM request_items WHERE purchase_request_id = $1`,
      [requestId]
    );
    return parseFloat(rows[0].total);
  },

  async getRequestBasics(requestId) {
    const { rows } = await query(
      `SELECT pr.id, pr.request_id, pr.requester_id, pr.funding_source, pr.status, pr.estimated_cost,
              u.full_name AS requester_name
         FROM purchase_requests pr JOIN users u ON u.id = pr.requester_id
        WHERE pr.id = $1`,
      [requestId]
    );
    return rows[0] || null;
  },

  async getJobRequestItems(jobId) {
    const { rows } = await query(
      `SELECT DISTINCT pr.id AS request_id, ri.item_name
         FROM purchase_requests pr
         JOIN request_items ri ON ri.purchase_request_id = pr.id
        WHERE pr.id IN (
          SELECT purchase_request_id FROM job_items WHERE job_id = $1
          UNION
          SELECT purchase_request_id FROM jobs WHERE id = $1 AND purchase_request_id IS NOT NULL
        )`,
      [jobId]
    );
    return rows;
  },

  async getJobPurchaseOrders(jobId) {
    const { rows } = await query(`SELECT id, items, total_amount FROM purchase_orders WHERE job_id = $1`, [jobId]);
    return rows;
  },

  async listEligibleAccounts() {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.faculty, u.department,
              COALESCE(r.display_name, u.role) AS role_name,
              COALESCE(r.permissions, '[]'::jsonb) AS permissions
         FROM users u
         LEFT JOIN system_roles r ON r.role_key = u.role
        WHERE u.status = 'active' AND COALESCE(u.is_admin, false) = false
        ORDER BY u.full_name`
    );
    return rows;
  },

  async findUsersWithPermission(permission) {
    const { rows } = await query(
      `SELECT u.id FROM users u
         JOIN system_roles r ON r.role_key = u.role AND r.is_active = true
        WHERE u.status = 'active' AND r.permissions::jsonb @> $1::jsonb`,
      [JSON.stringify([permission])]
    );
    return rows.map((r) => r.id);
  },
};
