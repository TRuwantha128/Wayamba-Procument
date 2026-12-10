import { query } from "../config/db.js";

export const userRepository = {
  async create({ fullName, email, passwordHash, role, faculty, department }) {
    const { rows } = await query(
      `INSERT INTO users (full_name, email, password_hash, role, faculty, department, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING id, full_name, email, role, faculty, department, status, created_at`,
      [fullName, email.toLowerCase(), passwordHash, role, faculty || null, department || null],
    );
    return rows[0];
  },

  async findByEmail(email) {
    const { rows } = await query("SELECT * FROM users WHERE email = $1", [
      email.toLowerCase(),
    ]);
    return rows[0] || null;
  },

  async findById(id) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department, status, is_admin, created_at, must_change_password, password_changed_at FROM users WHERE id = $1",
      [id],
    );
    return rows[0] || null;
  },

  async findByIdWithPassword(id) {
    const { rows } = await query("SELECT * FROM users WHERE id = $1", [id]);
    return rows[0] || null;
  },

  async updatePassword(id, passwordHash, mustChange = false) {
    const { rows } = await query(
      `UPDATE users
          SET password_hash = $2, must_change_password = $3, password_changed_at = $4
        WHERE id = $1
        RETURNING id, full_name, email, role, faculty, department, must_change_password, password_changed_at`,
      [id, passwordHash, mustChange, new Date()],
    );
    return rows[0] || null;
  },

  async createPasswordResetRequest(userId, note) {
    const existing = await query(
      "SELECT id FROM password_reset_requests WHERE user_id = $1 AND status = 'pending' LIMIT 1",
      [userId],
    );
    if (existing.rows[0]) {
      await query(
        "UPDATE password_reset_requests SET note = COALESCE($2, note), created_at = NOW() WHERE id = $1",
        [existing.rows[0].id, note || null],
      );
      return existing.rows[0];
    }
    const { rows } = await query(
      "INSERT INTO password_reset_requests (user_id, note) VALUES ($1, $2) RETURNING id",
      [userId, note || null],
    );
    return rows[0];
  },

  async findByIds(ids) {
    if (!ids || ids.length === 0) return [];
    const { rows } = await query(
      `SELECT id, role FROM users WHERE id = ANY($1::bigint[])`,
      [ids],
    );
    return rows;
  },

  async findByRole(role) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department FROM users WHERE role = $1 ORDER BY id ASC",
      [role],
    );
    return rows;
  },

  async findByPermissions(permissions) {
    const wanted = (Array.isArray(permissions) ? permissions : [permissions]).map((p) => String(p).toUpperCase());
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.faculty, u.department
         FROM users u
         JOIN system_roles r ON r.role_key = u.role AND r.is_active = TRUE
        WHERE COALESCE(u.status, 'active') = 'active'
          AND EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(r.permissions) p
             WHERE UPPER(p) = ANY($1::text[])
          )
        ORDER BY u.id ASC`,
      [wanted],
    );
    return rows;
  },

  async findByRoleAndFaculty(role, faculty) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department FROM users WHERE role = $1 AND faculty = $2 ORDER BY id ASC",
      [role, faculty],
    );
    return rows;
  },

  async findByRoleAndPremises(role, premises) {
    const { rows } = await query(
      `SELECT id, full_name, email, role, faculty, department 
       FROM users 
       WHERE role = $1 AND premises = $2 
       ORDER BY id ASC`,
      [role, premises],
    );
    return rows;
  },
  async setStatus(id, status) {
    const { rows } = await query(
      `UPDATE users SET status = $2 WHERE id = $1 RETURNING id, status`,
      [id, status],
    );
    return rows[0] || null;
  },
  async softDelete(id) {
    const { rows } = await query(
      `UPDATE users
          SET status = 'deleted',
              email = CONCAT('deleted.', id, '.', EXTRACT(EPOCH FROM NOW())::bigint, '.', email)
        WHERE id = $1 AND status <> 'deleted'
        RETURNING id`,
      [id],
    );
    return rows[0] || null;
  },
  async restore(id) {
    const { rows } = await query(
      `UPDATE users
          SET status = 'active',
              email = regexp_replace(email, '^deleted\\.[0-9]+\\.[0-9]+\\.', '')
        WHERE id = $1 AND status = 'deleted'
        RETURNING id, email`,
      [id],
    );
    return rows[0] || null;
  },

  async findByPermission(permissionKey, statusFilter = "active") {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.status, u.created_at
       FROM users u
       JOIN system_roles r ON r.role_key = u.role AND r.is_active = true
       WHERE r.permissions::jsonb @> $1::jsonb
       ${statusFilter ? "AND u.status = $2" : ""}
       ORDER BY u.created_at DESC`,
      statusFilter ? [JSON.stringify([permissionKey]), statusFilter] : [JSON.stringify([permissionKey])]
    );
    return rows;
  },
};