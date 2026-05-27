import { query } from "../config/db.js";

export const adminRepository = {
  // ── Users / Accounts ──────────────────────────────────────────────

  async findAllUsers(status = null) {
    const conditions = [];
    const params = [];
    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await query(
      `SELECT id, full_name, email, role, faculty, department, status, is_admin, created_at
       FROM users ${where} ORDER BY created_at DESC`,
      params
    );
    return rows;
  },

  async findUserById(id) {
    const { rows } = await query(
      `SELECT id, full_name, email, role, faculty, department, status, is_admin, created_at
       FROM users WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async updateUserStatus(id, status) {
    const { rows } = await query(
      `UPDATE users SET status = $1 WHERE id = $2
       RETURNING id, full_name, email, role, status`,
      [status, id]
    );
    return rows[0];
  },

  async findByEmailForAdmin(email) {
    const { rows } = await query(
      `SELECT * FROM users WHERE email = $1 AND is_admin = true`,
      [email.toLowerCase()]
    );
    return rows[0] || null;
  },

  // ── Reminders ─────────────────────────────────────────────────────

  async getReminders() {
    const { rows } = await query(
      `SELECT r.id, r.user_id, r.message, r.created_at,
              u.full_name AS user_name, u.email AS user_email, u.role
       FROM admin_reminders r
       JOIN users u ON u.id = r.user_id
       WHERE r.is_read = false
       ORDER BY r.created_at DESC`
    );
    return rows;
  },

  async createReminder(userId, message) {
    await query(
      `INSERT INTO admin_reminders (user_id, message) VALUES ($1, $2)`,
      [userId, message]
    );
  },

  async dismissReminder(id) {
    await query(
      `UPDATE admin_reminders SET is_read = true WHERE id = $1`,
      [id]
    );
  },

  // ── Faculties ─────────────────────────────────────────────────────

  async getAllFaculties() {
    const { rows } = await query(
      `SELECT * FROM faculties ORDER BY name ASC`
    );
    return rows;
  },

  async createFaculty(name, location, departments) {
  const { rows } = await query(
    `INSERT INTO faculties (name, location, departments) VALUES ($1, $2, $3) RETURNING *`,
    [name, location || null, JSON.stringify(departments || [])]
  );
  return rows[0];
},

async updateFaculty(id, name, location, is_active, departments) {
  const { rows } = await query(
    `UPDATE faculties SET name = $1, location = $2, is_active = $3, departments = $4
     WHERE id = $5 RETURNING *`,
    [name, location, is_active, JSON.stringify(departments || []), id]
  );
  return rows[0];
},

  // ── Roles ─────────────────────────────────────────────────────────

  async getAllRoles() {
    const { rows } = await query(
      `SELECT * FROM system_roles ORDER BY created_at ASC`
    );
    return rows;
  },

  async createRole(role_key, display_name, description, permissions) {
    const { rows } = await query(
      `INSERT INTO system_roles (role_key, display_name, description, permissions)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [role_key, display_name, description || null, JSON.stringify(permissions || [])]
    );
    return rows[0];
  },

  async updateRole(id, display_name, description, permissions, is_active) {
    const { rows } = await query(
      `UPDATE system_roles SET display_name = $1, description = $2,
       permissions = $3, is_active = $4 WHERE id = $5 RETURNING *`,
      [display_name, description, JSON.stringify(permissions || []), is_active, id]
    );
    return rows[0];
  },

  // ── Workflow Routes ───────────────────────────────────────────────

  async getAllWorkflows() {
    const { rows } = await query(
      `SELECT w.*,
              r.full_name AS requester_name, r.email AS requester_email, r.role AS requester_role,
              a.full_name AS approver_name, a.email AS approver_email
       FROM workflow_routes w
       JOIN users r ON r.id = w.requester_id
       LEFT JOIN users a ON a.id = w.approver_id
       ORDER BY r.full_name ASC`
    );
    return rows;
  },

  async upsertWorkflow(requester_id, approver_role, approver_id) {
    const { rows } = await query(
      `INSERT INTO workflow_routes (requester_id, approver_role, approver_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (requester_id, approver_role)
       DO UPDATE SET approver_id = $3, updated_at = NOW()
       RETURNING *`,
      [requester_id, approver_role, approver_id]
    );
    return rows[0];
  },

  async deleteWorkflow(id) {
    await query(`DELETE FROM workflow_routes WHERE id = $1`, [id]);
  },

  // ── Stats ─────────────────────────────────────────────────────────

  async getStats() {
    const [users, pending, faculties, roles, requests] = await Promise.all([
      query(`SELECT COUNT(*) FROM users WHERE is_admin = false`),
      query(`SELECT COUNT(*) FROM users WHERE status = 'pending' AND is_admin = false`),
      query(`SELECT COUNT(*) FROM faculties WHERE is_active = true`),
      query(`SELECT COUNT(*) FROM system_roles WHERE is_active = true`),
      query(`SELECT COUNT(*) FROM purchase_requests`),
    ]);
    return {
      totalUsers:     parseInt(users.rows[0].count),
      pendingUsers:   parseInt(pending.rows[0].count),
      faculties:      parseInt(faculties.rows[0].count),
      roles:          parseInt(roles.rows[0].count),
      totalRequests:  parseInt(requests.rows[0].count),
    };
  },

  // ── Audit Log ─────────────────────────────────────────────────────

  async logAction(admin_id, action, target_type, target_id, details) {
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [admin_id, action, target_type || null, target_id || null, JSON.stringify(details || {})]
    );
  },

  async getAuditLog(limit = 100) {
    const { rows } = await query(
      `SELECT l.*, u.full_name AS admin_name, u.email AS admin_email
       FROM admin_audit_log l
       LEFT JOIN users u ON u.id = l.admin_id
       ORDER BY l.created_at DESC LIMIT $1`,
      [limit]
    );
    return rows;
  },

  // ── All Requests (admin view) ─────────────────────────────────────

  async getAllRequests() {
    const { rows } = await query(
      `SELECT r.*, u.full_name AS requester_name, u.faculty
       FROM requests r
       LEFT JOIN users u ON u.id = r.requester_id
       ORDER BY r.created_at DESC`
    );
    return rows;
  },
  async getAllFaculties() {
  const { rows } = await query(
    `SELECT f.*,
       COALESCE(
         json_agg(
           json_build_object('id', d.id, 'name', d.name)
           ORDER BY d.name
         ) FILTER (WHERE d.id IS NOT NULL),
         '[]'
       ) AS departments
     FROM faculties f
     LEFT JOIN faculty_departments d ON d.faculty_id = f.id
     GROUP BY f.id
     ORDER BY f.name ASC`
  );
  return rows;
},

async createFaculty(name, location) {
  const { rows } = await query(
    `INSERT INTO faculties (name, location) VALUES ($1, $2) RETURNING *`,
    [name, location || null]
  );
  return rows[0];
},

async updateFaculty(id, name, location, is_active) {
  const { rows } = await query(
    `UPDATE faculties SET name = $1, location = $2, is_active = $3
     WHERE id = $4 RETURNING *`,
    [name, location, is_active, id]
  );
  return rows[0];
},

async addDepartment(facultyId, name) {
  const { rows } = await query(
    `INSERT INTO faculty_departments (faculty_id, name) VALUES ($1, $2)
     ON CONFLICT (faculty_id, name) DO NOTHING RETURNING *`,
    [facultyId, name.toUpperCase().trim()]
  );
  return rows[0];
},

async updateDepartment(id, name) {
  const { rows } = await query(
    `UPDATE faculty_departments SET name = $1 WHERE id = $2 RETURNING *`,
    [name.toUpperCase().trim(), id]
  );
  return rows[0];
},

async deleteDepartment(id) {
  await query(`DELETE FROM faculty_departments WHERE id = $1`, [id]);
},
};
