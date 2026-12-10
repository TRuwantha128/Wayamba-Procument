import { query } from "../config/db.js";

export const BACKUP_KINDS = {
  DB_DUMP:      { label: "Database backup",            maxAgeHours: 26,     kinds: ["DB_DUMP"] },
  FILES:        { label: "Documents & settings",       maxAgeHours: 26,     kinds: ["FILES"] },
  OFFSITE:      { label: "Offsite copy",               maxAgeHours: 26,     kinds: ["OFFSITE"] },
  PITR:         { label: "Point-in-time recovery",     maxAgeHours: 26,     kinds: ["PITR_FULL", "PITR_DIFF", "PITR_INCR"], optional: true },
  PITR_FULL:    { label: "Weekly full base backup",    maxAgeHours: 24 * 8, kinds: ["PITR_FULL"], optional: true, configuredBy: ["PITR_FULL", "PITR_DIFF", "PITR_INCR"] },
  RESTORE_TEST: { label: "Automatic restore test",     maxAgeHours: 24 * 8, kinds: ["RESTORE_TEST"] },
};

export const backupRepository = {
  async latestPerKind() {
    const { rows } = await query(
      `SELECT DISTINCT ON (kind) *
       FROM backup_runs
       ORDER BY kind, started_at DESC`,
    );
    return rows;
  },

  async lastSuccessPerKind() {
    const { rows } = await query(
      `SELECT DISTINCT ON (kind) *
       FROM backup_runs
       WHERE status = 'SUCCESS'
       ORDER BY kind, finished_at DESC`,
    );
    return rows;
  },

  async recentRuns(limit = 30) {
    const { rows } = await query(
      `SELECT * FROM backup_runs ORDER BY started_at DESC LIMIT $1`,
      [limit],
    );
    return rows;
  },

  async openRequest() {
    const { rows } = await query(
      `SELECT r.*, u.full_name AS requested_by_name
       FROM backup_requests r
       LEFT JOIN users u ON u.id = r.requested_by
       WHERE r.status IN ('PENDING', 'RUNNING')
       ORDER BY r.requested_at DESC
       LIMIT 1`,
    );
    return rows[0] || null;
  },

  async lastRequest() {
    const { rows } = await query(
      `SELECT r.*, u.full_name AS requested_by_name
       FROM backup_requests r
       LEFT JOIN users u ON u.id = r.requested_by
       ORDER BY r.requested_at DESC
       LIMIT 1`,
    );
    return rows[0] || null;
  },

  async createRequest(userId) {
    const { rows } = await query(
      `INSERT INTO backup_requests (requested_by) VALUES ($1) RETURNING *`,
      [userId],
    );
    return rows[0];
  },

  async schedule() {
    const { rows } = await query(
      `SELECT st.*, u.full_name AS updated_by_name
       FROM backup_schedule_state st
       LEFT JOIN users u ON u.id = st.updated_by`,
    );
    return rows[0] || null;
  },

  async updateSchedule(fields, userId) {
    const { rows } = await query(
      `UPDATE backup_settings
       SET daily_enabled = $1,
           daily_time = $2,
           restore_test_enabled = $3,
           restore_test_day = $4,
           restore_test_time = $5,
           updated_by = $6,
           updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [fields.daily_enabled, fields.daily_time, fields.restore_test_enabled,
       fields.restore_test_day, fields.restore_test_time, userId],
    );
    return rows[0];
  },

  async cancelRequest(id) {
    const { rows } = await query(
      `UPDATE backup_requests
       SET status = 'CANCELLED', finished_at = NOW(), message = 'Cancelled by admin'
       WHERE id = $1 AND status = 'PENDING'
       RETURNING *`,
      [id],
    );
    return rows[0] || null;
  },

  async databaseSize() {
    const { rows } = await query(`SELECT pg_database_size(current_database())::bigint AS bytes`);
    return Number(rows[0]?.bytes || 0);
  },

  async recycleBinCounts() {
    const { rows } = await query(
      `SELECT
         (SELECT COUNT(*) FROM request_attachments WHERE deleted_at IS NOT NULL)::int AS request_files,
         (SELECT COUNT(*) FROM urgent_procurement_files WHERE deleted_at IS NOT NULL)::int AS urgent_files`,
    );
    return rows[0];
  },
};
