import * as db from "../config/db.js";

const ELIGIBLE_MEMBER_SQL = `
  COALESCE(m.member_type, 'TEC_BOARD') = 'TEC_BOARD'
  AND m.is_active = TRUE
  AND m.deleted_at IS NULL
  AND u.status = 'active'
`;

export const tecEvaluationRepository = {
  async listEligibleMembers() {
    const { rows } = await db.query(
      `SELECT m.id, m.user_id, u.full_name, u.email
         FROM tec_board_members m
         JOIN users u ON u.id = m.user_id
        WHERE ${ELIGIBLE_MEMBER_SQL}
        ORDER BY u.full_name ASC`
    );
    return rows;
  },

  async countScheduleMembers(scheduleId, round) {
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS count FROM tec_schedule_members WHERE tec_schedule_id = $1 AND round = $2`,
      [scheduleId, round]
    );
    return rows[0].count;
  },

  async seedScheduleMembers(scheduleId, round, memberIds) {
    for (const memberId of memberIds) {
      await db.query(
        `INSERT INTO tec_schedule_members (tec_schedule_id, tec_member_id, round, state)
         VALUES ($1, $2, $3, 'NOT_STARTED')
         ON CONFLICT (tec_schedule_id, tec_member_id, round) DO NOTHING`,
        [scheduleId, memberId, round]
      );
    }
  },

  async getScheduleMembers(scheduleId, round) {
    const { rows } = await db.query(
      `SELECT sm.tec_member_id, sm.state, sm.remarks, sm.submitted_at, sm.updated_at,
              m.user_id, m.designation, m.department, m.specialization,
              (${ELIGIBLE_MEMBER_SQL}) AS eligible,
              u.full_name, u.email
         FROM tec_schedule_members sm
         JOIN tec_board_members m ON m.id = sm.tec_member_id
         JOIN users u ON u.id = m.user_id
        WHERE sm.tec_schedule_id = $1 AND sm.round = $2
        ORDER BY u.full_name ASC`,
      [scheduleId, round]
    );
    return rows;
  },

  async setMemberState(scheduleId, memberId, round, { state, remarks }) {
    const { rows } = await db.query(
      `UPDATE tec_schedule_members
          SET state = $4,
              remarks = $5,
              submitted_at = CASE WHEN $4 = 'SUBMITTED' THEN NOW() ELSE NULL END,
              updated_at = NOW()
        WHERE tec_schedule_id = $1 AND tec_member_id = $2 AND round = $3
        RETURNING *`,
      [scheduleId, memberId, round, state, remarks ?? null]
    );
    return rows[0] || null;
  },

  async replaceMemberDecisions(scheduleId, memberId, round, decisions) {
    await db.query(
      `DELETE FROM tec_member_item_decisions WHERE tec_schedule_id = $1 AND tec_member_id = $2 AND round = $3`,
      [scheduleId, memberId, round]
    );
    for (const d of decisions) {
      await db.query(
        `INSERT INTO tec_member_item_decisions
           (tec_schedule_id, tec_member_id, round, request_item_id, supplier_id, decision, remarks)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [scheduleId, memberId, round, d.requestItemId, d.supplierId, d.decision, d.remarks || null]
      );
    }
  },

  async getMemberDecisions(scheduleId, round) {
    const { rows } = await db.query(
      `SELECT tec_member_id, request_item_id, supplier_id, decision, remarks, updated_at
         FROM tec_member_item_decisions
        WHERE tec_schedule_id = $1 AND round = $2`,
      [scheduleId, round]
    );
    return rows;
  },

  async getJobSuppliers(jobId) {
    const { rows } = await db.query(
      `SELECT js.supplier_id, s.name, s.email, js.quotation_received, js.quoted_price, js.submission_date
         FROM job_suppliers js
         JOIN suppliers s ON s.id = js.supplier_id
        WHERE js.job_id = $1
        ORDER BY s.name ASC`,
      [jobId]
    );
    return rows;
  },

  async getJobItemPrices(jobId) {
    const { rows } = await db.query(
      `SELECT supplier_id, request_item_id, unit_price, quantity, total_price,
              vat_percentage, vat_received, brand, model, country_of_origin
         FROM supplier_item_prices
        WHERE job_id = $1`,
      [jobId]
    );
    return rows;
  },

  async getScheduleWithJob(scheduleId) {
    const { rows } = await db.query(
      `SELECT ts.*, j.job_number, j.procurement_method, j.assigned_clerk_id,
              sb.full_name AS sent_by_name, db2.full_name AS decided_by_name
         FROM tec_schedules ts
         JOIN jobs j ON j.id = ts.job_id
         LEFT JOIN users sb ON sb.id = ts.schedule_sent_by
         LEFT JOIN users db2 ON db2.id = ts.decided_by
        WHERE ts.id = $1`,
      [scheduleId]
    );
    return rows[0] || null;
  },

  async listPendingScheduleIds() {
    const { rows } = await db.query(`SELECT id FROM tec_schedules WHERE tec_decision_status = 'PENDING'`);
    return rows.map((r) => r.id);
  },

  async replaceFinalItemDecisions(scheduleId, rows) {
    await db.query(`DELETE FROM tec_item_decisions WHERE tec_schedule_id = $1`, [scheduleId]);
    for (const r of rows) {
      await db.query(
        `INSERT INTO tec_item_decisions (tec_schedule_id, purchase_request_id, request_item_id, supplier_id, decision, remarks)
         VALUES ($1, (SELECT purchase_request_id FROM request_items WHERE id = $2), $2, $3, $4, $5)`,
        [scheduleId, r.requestItemId, r.supplierId, r.decision, r.remarks || null]
      );
    }
  },

  async getFinalItemDecisions(scheduleId) {
    const { rows } = await db.query(
      `SELECT request_item_id, supplier_id, decision, remarks
         FROM tec_item_decisions
        WHERE tec_schedule_id = $1`,
      [scheduleId]
    );
    return rows;
  },

  async finalizeSchedule(scheduleId, { status, notes, decidedBy, outcome }) {
    const { rows } = await db.query(
      `UPDATE tec_schedules
          SET tec_decision_status = $2,
              tec_decision_notes = $3,
              decided_by = $4,
              decided_at = NOW(),
              outcome = $5,
              updated_at = NOW()
        WHERE id = $1 AND tec_decision_status = 'PENDING'
        RETURNING *`,
      [scheduleId, status, notes || null, decidedBy || null, JSON.stringify(outcome)]
    );
    return rows[0] || null;
  },

  async updateOutcome(scheduleId, outcome) {
    await db.query(`UPDATE tec_schedules SET outcome = $2, updated_at = NOW() WHERE id = $1`, [
      scheduleId,
      JSON.stringify(outcome),
    ]);
  },

  async startNewRound(scheduleId, userId) {
    const { rows } = await db.query(
      `UPDATE tec_schedules
          SET round = round + 1,
              tec_decision_status = 'PENDING',
              tec_decision_notes = NULL,
              decided_at = NULL,
              decided_by = NULL,
              outcome = NULL,
              schedule_sent_by = $2,
              schedule_sent_at = NOW(),
              updated_at = NOW()
        WHERE id = $1
        RETURNING id, job_id, schedule_sent_by, schedule_sent_at, tec_decision_status, round, created_at`,
      [scheduleId, userId]
    );
    await db.query(`DELETE FROM tec_item_decisions WHERE tec_schedule_id = $1`, [scheduleId]);
    await db.query(`DELETE FROM tec_schedule_decisions WHERE tec_schedule_id = $1`, [scheduleId]);
    return rows[0] || null;
  },

  async listMemberSchedules(memberId) {
    const { rows } = await db.query(
      `SELECT ts.id, ts.job_id, ts.tec_decision_status, ts.schedule_sent_at, ts.round, ts.decided_at, ts.outcome,
              j.job_number, j.procurement_method,
              sb.full_name AS sent_by_name,
              sm.state AS my_state, sm.submitted_at AS my_submitted_at, sm.remarks AS my_remarks,
              (SELECT COUNT(*)::int FROM tec_schedule_members x
                 JOIN tec_board_members m ON m.id = x.tec_member_id
                 JOIN users u ON u.id = m.user_id
                WHERE x.tec_schedule_id = ts.id AND x.round = ts.round AND ${ELIGIBLE_MEMBER_SQL}) AS assigned_count,
              (SELECT COUNT(*)::int FROM tec_schedule_members x
                 JOIN tec_board_members m ON m.id = x.tec_member_id
                 JOIN users u ON u.id = m.user_id
                WHERE x.tec_schedule_id = ts.id AND x.round = ts.round AND x.state = 'SUBMITTED'
                  AND ${ELIGIBLE_MEMBER_SQL}) AS submitted_count,
              (SELECT COUNT(*)::int FROM job_items ji WHERE ji.job_id = j.id) AS item_count,
              (SELECT COUNT(*)::int FROM job_suppliers js WHERE js.job_id = j.id AND js.quotation_received = TRUE) AS quote_count,
              (SELECT MAX(tsn.id) FROM tec_schedule_notifications tsn
                WHERE tsn.tec_schedule_id = ts.id AND tsn.tec_member_id = sm.tec_member_id) AS notif_id,
              (SELECT COALESCE(bool_or(NOT tsn.is_read), FALSE) FROM tec_schedule_notifications tsn
                WHERE tsn.tec_schedule_id = ts.id AND tsn.tec_member_id = sm.tec_member_id) AS unread,
              cr.id AS report_id, cr.generated_at AS report_generated_at,
              ca.committee_type, ca.status AS committee_status
         FROM tec_schedule_members sm
         JOIN tec_schedules ts ON ts.id = sm.tec_schedule_id AND ts.round = sm.round
         JOIN jobs j ON j.id = ts.job_id
         LEFT JOIN users sb ON sb.id = ts.schedule_sent_by
         LEFT JOIN LATERAL (
           SELECT id, generated_at FROM committee_reports
            WHERE tec_schedule_id = ts.id ORDER BY generated_at DESC LIMIT 1
         ) cr ON TRUE
         LEFT JOIN LATERAL (
           SELECT committee_type, status FROM committee_approvals
            WHERE committee_report_id = cr.id ORDER BY created_at DESC LIMIT 1
         ) ca ON TRUE
        WHERE sm.tec_member_id = $1
        ORDER BY ts.schedule_sent_at DESC`,
      [memberId]
    );
    return rows;
  },

  async markScheduleNotificationsRead(scheduleId, memberId) {
    await db.query(
      `UPDATE tec_schedule_notifications SET is_read = TRUE
        WHERE tec_schedule_id = $1 AND tec_member_id = $2 AND is_read = FALSE`,
      [scheduleId, memberId]
    );
  },

  async getLatestCommitteeReport(scheduleId) {
    const { rows } = await db.query(
      `SELECT cr.id, cr.generated_at, cr.report_data, ca.committee_type, ca.status, ca.decision
         FROM committee_reports cr
         LEFT JOIN LATERAL (
           SELECT committee_type, status, decision FROM committee_approvals
            WHERE committee_report_id = cr.id ORDER BY created_at DESC LIMIT 1
         ) ca ON TRUE
        WHERE cr.tec_schedule_id = $1
        ORDER BY cr.generated_at DESC
        LIMIT 1`,
      [scheduleId]
    );
    return rows[0] || null;
  },

  async getSetting(key) {
    const { rows } = await db.query(`SELECT setting_value, updated_at FROM system_settings WHERE setting_key = $1`, [key]);
    return rows[0] || null;
  },

  async setSetting(key, value, userId, description) {
    const { rows } = await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, description, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (setting_key)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING setting_value, updated_at`,
      [key, String(value), description || null, userId || null]
    );
    return rows[0];
  },
};
