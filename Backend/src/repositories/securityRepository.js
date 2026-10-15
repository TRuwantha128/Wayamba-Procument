import { query } from "../config/db.js";

const ACCOUNT_COLUMNS = `
  a.id, a.gate_name, a.username, a.is_active, a.token_version, a.last_login_at, a.created_at, a.updated_at`;

export const securityRepository = {
  // ── Gate accounts ───────────────────────────────────────────────────────
  async findById(id) {
    const { rows } = await query(`SELECT ${ACCOUNT_COLUMNS} FROM security_accounts a WHERE a.id = $1`, [id]);
    return rows[0] || null;
  },

  async findByUsername(username) {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, a.password_hash FROM security_accounts a WHERE LOWER(a.username) = LOWER($1)`,
      [username],
    );
    return rows[0] || null;
  },

  async list() {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, u.full_name AS created_by_name,
              ls.guard_name AS last_guard_name, ls.started_at AS last_session_started_at, ls.ended_at AS last_session_ended_at,
              (SELECT COUNT(*)::int FROM gate_pass_scans sc
                WHERE sc.account_id = a.id AND sc.created_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Colombo') AT TIME ZONE 'Asia/Colombo') AS scans_today
         FROM security_accounts a
         LEFT JOIN users u ON u.id = a.created_by
         LEFT JOIN LATERAL (
           SELECT guard_name, started_at, ended_at FROM security_sessions s
            WHERE s.account_id = a.id ORDER BY s.started_at DESC LIMIT 1
         ) ls ON TRUE
        ORDER BY a.is_active DESC, a.gate_name, a.id`,
    );
    return rows;
  },

  async create({ gateName, username, passwordHash, createdBy }) {
    const { rows } = await query(
      `INSERT INTO security_accounts (gate_name, username, password_hash, created_by)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [gateName, username, passwordHash, createdBy],
    );
    return rows[0];
  },

  async rename(id, gateName) {
    await query(`UPDATE security_accounts SET gate_name = $2, updated_at = NOW() WHERE id = $1`, [id, gateName]);
  },

  // Changing the password or turning the login off signs out every phone using it.
  async setPassword(id, passwordHash) {
    await query(
      `UPDATE security_accounts SET password_hash = $2, token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
      [id, passwordHash],
    );
    await this.endAllSessions(id);
  },

  async setActive(id, active) {
    await query(
      `UPDATE security_accounts
          SET is_active = $2, token_version = token_version + CASE WHEN $2 THEN 0 ELSE 1 END, updated_at = NOW()
        WHERE id = $1`,
      [id, active],
    );
    if (!active) await this.endAllSessions(id);
  },

  // ── Duty sessions ───────────────────────────────────────────────────────
  async startSession(accountId, guardName, { ip, device }) {
    const { rows } = await query(
      `INSERT INTO security_sessions (account_id, guard_name, ip, device) VALUES ($1, $2, $3, $4)
       RETURNING id, account_id, guard_name, started_at`,
      [accountId, guardName, ip || null, device || null],
    );
    await query(`UPDATE security_accounts SET last_login_at = NOW() WHERE id = $1`, [accountId]);
    return rows[0];
  },

  async findSession(id) {
    const { rows } = await query(
      `SELECT id, account_id, guard_name, started_at, last_seen_at, ended_at FROM security_sessions WHERE id = $1`,
      [id],
    );
    return rows[0] || null;
  },

  async touchSession(id) {
    await query(
      `UPDATE security_sessions SET last_seen_at = NOW() WHERE id = $1 AND last_seen_at < NOW() - INTERVAL '1 minute'`,
      [id],
    );
  },

  async endSession(id) {
    await query(`UPDATE security_sessions SET ended_at = NOW() WHERE id = $1 AND ended_at IS NULL`, [id]);
  },

  async endAllSessions(accountId) {
    await query(`UPDATE security_sessions SET ended_at = NOW() WHERE account_id = $1 AND ended_at IS NULL`, [accountId]);
  },

  async listSessions({ accountId, limit = 100 } = {}) {
    const { rows } = await query(
      `SELECT s.id, s.account_id, a.gate_name, a.username, s.guard_name, s.device, s.started_at, s.last_seen_at, s.ended_at,
              (SELECT COUNT(*)::int FROM gate_pass_scans sc WHERE sc.session_id = s.id) AS scans
         FROM security_sessions s
         JOIN security_accounts a ON a.id = s.account_id
        WHERE ($1::bigint IS NULL OR s.account_id = $1)
        ORDER BY s.started_at DESC
        LIMIT $2`,
      [accountId || null, limit],
    );
    return rows;
  },

  // ── Gate passes at the gate ─────────────────────────────────────────────
  async findPassIdByToken(token) {
    const { rows } = await query(`SELECT id FROM gate_passes WHERE qr_token = $1`, [token]);
    return rows[0]?.id || null;
  },

  async findPassByNumber(passNumber) {
    const { rows } = await query(`SELECT id, verify_code FROM gate_passes WHERE UPPER(pass_number) = UPPER($1)`, [passNumber]);
    return rows[0] || null;
  },

  async logScan(scan) {
    const { rows } = await query(
      `INSERT INTO gate_pass_scans
         (account_id, session_id, gate_name, guard_name, gate_pass_id, vehicle_id, vehicle_number, action, result, entered_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, created_at`,
      [scan.accountId, scan.sessionId, scan.gateName, scan.guardName, scan.passId || null, scan.vehicleId || null,
        scan.vehicleNumber || null, scan.action, scan.result, scan.enteredCode || null],
    );
    return rows[0];
  },

  // The guard checked this pass in this duty session in the last few hours.
  async checkedInSession(sessionId, passId, hours = 6) {
    const { rows } = await query(
      `SELECT 1 FROM gate_pass_scans
        WHERE session_id = $1 AND gate_pass_id = $2 AND action = 'CHECK'
          AND created_at > NOW() - make_interval(hours => $3)
        LIMIT 1`,
      [sessionId, passId, hours],
    );
    return rows.length > 0;
  },

  // Entry and exit only change a vehicle that is still in the expected state, so two gates cannot both record it.
  async markEntered(vehicleId, { gateName, guardName }) {
    const { rows } = await query(
      `UPDATE gate_pass_vehicles
          SET entered_at = NOW(), entered_gate = $2, entered_guard = $3, exited_at = NULL, exited_gate = NULL, exited_guard = NULL
        WHERE id = $1 AND (entered_at IS NULL OR exited_at IS NOT NULL)
        RETURNING id`,
      [vehicleId, gateName, guardName],
    );
    return rows.length > 0;
  },

  async markExited(vehicleId, { gateName, guardName }) {
    const { rows } = await query(
      `UPDATE gate_pass_vehicles
          SET exited_at = NOW(), exited_gate = $2, exited_guard = $3
        WHERE id = $1 AND entered_at IS NOT NULL AND exited_at IS NULL
        RETURNING id`,
      [vehicleId, gateName, guardName],
    );
    return rows.length > 0;
  },

  async listScans({ accountId, sessionId, since, limit = 200 } = {}) {
    const { rows } = await query(
      `SELECT sc.id, sc.account_id, sc.gate_name, sc.guard_name, sc.gate_pass_id, gp.pass_number, s.name AS supplier_name,
              sc.vehicle_number, sc.action, sc.result, sc.entered_code, sc.created_at
         FROM gate_pass_scans sc
         LEFT JOIN gate_passes gp ON gp.id = sc.gate_pass_id
         LEFT JOIN suppliers s ON s.id = gp.supplier_id
        WHERE ($1::bigint IS NULL OR sc.account_id = $1)
          AND ($2::bigint IS NULL OR sc.session_id = $2)
          AND ($3::timestamptz IS NULL OR sc.created_at >= $3)
        ORDER BY sc.created_at DESC, sc.id DESC
        LIMIT $4`,
      [accountId || null, sessionId || null, since || null, limit],
    );
    return rows;
  },
};
