import { query } from "../config/db.js";

export const adminRepository = {

  // ── Users / Accounts ──────────────────────────────────────────────

  async findAllUsers(status = null) {
    const conditions = [];
    const params = [];
    if (status) {
      params.push(status);
      conditions.push(`u.status = $${params.length}`);
    } else {
      conditions.push(`u.status <> 'deleted'`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    // Permissions belong to the role, not the user row, so they are joined in
    // here: callers such as the workflow-route requester picker need to know
    // which accounts may actually submit requests.
    const { rows } = await query(
      `SELECT u.id, u.full_name,
              regexp_replace(u.email, '^deleted\\.[0-9]+\\.[0-9]+\\.', '') AS email,
              u.role, u.faculty, u.department,
              u.status, u.is_admin, u.created_at, u.must_change_password,
              COALESCE(r.permissions, '[]'::jsonb) AS permissions
       FROM users u
       LEFT JOIN system_roles r ON r.role_key = u.role
       ${where}
       ORDER BY u.created_at DESC`,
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

  // ── Password reset requests ───────────────────────────────────────

  async getPasswordResetRequests() {
    const { rows } = await query(
      `SELECT p.id, p.user_id, p.note, p.created_at,
              u.full_name AS user_name, u.email AS user_email, u.role, u.faculty, u.department, u.status
       FROM password_reset_requests p
       JOIN users u ON u.id = p.user_id
       WHERE p.status = 'pending'
       ORDER BY p.created_at DESC`
    );
    return rows;
  },

  async resolvePasswordResetRequests(userId, adminId) {
    await query(
      `UPDATE password_reset_requests
          SET status = 'resolved', resolved_at = NOW(), resolved_by = $2
        WHERE user_id = $1 AND status = 'pending'`,
      [userId, adminId]
    );
  },

  async dismissPasswordResetRequest(id, adminId) {
    const { rows } = await query(
      `UPDATE password_reset_requests
          SET status = 'dismissed', resolved_at = NOW(), resolved_by = $2
        WHERE id = $1 AND status = 'pending'
        RETURNING id, user_id`,
      [id, adminId]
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
  async deleteFaculty(id) {
    // Remove departments first (FK: faculty_departments.faculty_id → faculties.id)
    await query(`DELETE FROM faculty_departments WHERE faculty_id = $1`, [id]);
    const { rows } = await query(
      `DELETE FROM faculties WHERE id = $1 RETURNING *`,
      [id]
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
// ── Locations ─────────────────────────────────────────────────────

  async getAllLocations() {
    const { rows } = await query(`SELECT * FROM locations ORDER BY name ASC`);
    return rows;
  },

  async createLocation(name) {
    const { rows } = await query(
      `INSERT INTO locations (name) VALUES ($1) RETURNING *`,
      [name.trim()]
    );
    return rows[0];
  },

  async updateLocation(id, name, is_active) {
    const { rows } = await query(
      `UPDATE locations SET name = $1, is_active = $2 WHERE id = $3 RETURNING *`,
      [name.trim(), is_active, id]
    );
    return rows[0];
  },

  async getRolesUsingLocation(id) {
    const { rows } = await query(
      `SELECT display_name, deleted_at FROM system_roles WHERE location_id = $1 ORDER BY display_name`,
      [id]
    );
    return rows;
  },

  async deleteLocation(id) {
    await query(`DELETE FROM locations WHERE id = $1`, [id]);
  },
  // ── Roles ─────────────────────────────────────────────────────────

  async getAllRoles() {
  const { rows } = await query(
    `SELECT r.*, l.name AS location_name, f.name AS faculty_name
FROM system_roles r
LEFT JOIN locations l ON l.id = r.location_id
LEFT JOIN faculties f ON f.id = r.faculty_id
WHERE r.deleted_at IS NULL
ORDER BY r.created_at ASC`
  );
  return rows;
},

async getDeletedRoles() {
  const { rows } = await query(
    `SELECT r.*, l.name AS location_name, f.name AS faculty_name
FROM system_roles r
LEFT JOIN locations l ON l.id = r.location_id
LEFT JOIN faculties f ON f.id = r.faculty_id
WHERE r.deleted_at IS NOT NULL
ORDER BY r.deleted_at DESC`
  );
  return rows;
},

async createRole(role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids, requires_faculty) {
  const { rows } = await query(
    `INSERT INTO system_roles (role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids, requires_faculty)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [role_key, display_name, description || null, JSON.stringify(permissions || []), location_id || null, work_queue_type || null, faculty_id || null, JSON.stringify(department_ids || []), !!requires_faculty]
  );
  return rows[0];
},

async updateRole(id, display_name, description, permissions, is_active, location_id, work_queue_type, faculty_id, department_ids, requires_faculty) {
  const { rows } = await query(
    `UPDATE system_roles SET display_name = $1, description = $2,
     permissions = $3, is_active = $4, location_id = $5, work_queue_type = $6, faculty_id = $7, department_ids = $8,
     requires_faculty = COALESCE($10, requires_faculty) WHERE id = $9 RETURNING *`,
    [display_name, description, JSON.stringify(permissions || []), is_active, location_id || null, work_queue_type || null, faculty_id || null, JSON.stringify(department_ids || []), id, typeof requires_faculty === "boolean" ? requires_faculty : null]
  );
  return rows[0];
},
async deleteRole(id) {
  // Soft delete — moves the role to the trash instead of erasing it.
  // Also turns it inactive so every is_active-gated permission check
  // (login, requester pickers, workflow routing) stops honouring it.
  const { rows } = await query(
    `UPDATE system_roles SET deleted_at = NOW(), is_active = FALSE
      WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    [id]
  );
  return rows[0] || null;
},
async restoreRole(id) {
  const { rows } = await query(
    `UPDATE system_roles SET deleted_at = NULL, is_active = TRUE
      WHERE id = $1 AND deleted_at IS NOT NULL RETURNING *`,
    [id]
  );
  return rows[0] || null;
},
async permanentlyDeleteRole(id) {
  const { rows } = await query(
    `DELETE FROM system_roles WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id`,
    [id]
  );
  return rows[0] || null;
},
async getRoleById(id) {
  const { rows } = await query(`SELECT * FROM system_roles WHERE id = $1`, [id]);
  return rows[0] || null;
},
async getRoleByKey(roleKey) {
  const { rows } = await query(`SELECT * FROM system_roles WHERE role_key = $1`, [roleKey]);
  return rows[0] || null;
},

async countUsersByRole(roleKey) {
  const { rows } = await query(
    `SELECT COUNT(*) FROM users WHERE role = $1 AND status NOT IN ('rejected', 'deleted')`,
    [roleKey]
  );
  return parseInt(rows[0].count, 10);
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

  // ── System settings ─────────────────────────────────────────────
  async getAllSettings() {
    const { rows } = await query(
      `SELECT setting_key, setting_value, description, updated_at
       FROM system_settings ORDER BY setting_key ASC`
    );
    return rows;
  },

  async getSetting(key) {
    const { rows } = await query(
      `SELECT setting_value FROM system_settings WHERE setting_key = $1`,
      [key]
    );
    return rows[0]?.setting_value ?? null;
  },

  async updateSetting(key, value, updatedBy) {
    const { rows } = await query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (setting_key) DO UPDATE
         SET setting_value = EXCLUDED.setting_value,
             updated_by    = EXCLUDED.updated_by,
             updated_at    = NOW()
       RETURNING setting_key, setting_value, updated_at`,
      [key, String(value), updatedBy || null]
    );
    return rows[0];
  },

  async getStats() {
    const [users, pending, faculties, roles, requests] = await Promise.all([
      query(`SELECT COUNT(*) FROM users WHERE is_admin = false`),
      query(`SELECT COUNT(*) FROM users WHERE status = 'pending' AND is_admin = false`),
      query(`SELECT COUNT(*) FROM faculties WHERE is_active = true`),
      query(`SELECT COUNT(*) FROM system_roles WHERE is_active = true`),
      query(`SELECT COUNT(*) FROM purchase_requests`),
    ]);
    return {
      totalUsers:    parseInt(users.rows[0].count),
      pendingUsers:  parseInt(pending.rows[0].count),
      faculties:     parseInt(faculties.rows[0].count),
      roles:         parseInt(roles.rows[0].count),
      totalRequests: parseInt(requests.rows[0].count),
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

  async getAuditLog({ source = "admin", search, action, actorId, from, to, limit = 50, offset = 0 } = {}) {
    const adminFeed = `
      SELECT 'a' || l.id AS key, l.admin_id AS actor_id, u.full_name AS actor_name, u.email AS actor_email,
             l.action, l.target_type, l.target_id, NULL::text AS target_ref,
             l.details, l.created_at
      FROM admin_audit_log l
      LEFT JOIN users u ON u.id = l.admin_id`;

    const activityFeed = `
      SELECT 'r' || pr.id AS key, pr.requester_id AS actor_id, u.full_name AS actor_name, u.email AS actor_email,
             'REQUEST_SUBMITTED'::text AS action, 'request'::text AS target_type, pr.id AS target_id, pr.request_id AS target_ref,
             jsonb_build_object('item', pr.item_name, 'track', pr.procurement_method,
                                'funding', pr.funding_source, 'department', pr.department) AS details,
             pr.created_at
      FROM purchase_requests pr
      LEFT JOIN users u ON u.id = pr.requester_id
      UNION ALL
      SELECT 'p' || a.id, a.approver_id, u.full_name, u.email,
             'REQUEST_' || a.decision, 'request', pr.id, pr.request_id,
             jsonb_build_object('approver_role', a.approver_role, 'comments', a.comments),
             a.decided_at
      FROM approvals a
      JOIN purchase_requests pr ON pr.id = a.purchase_request_id
      LEFT JOIN users u ON u.id = a.approver_id
      WHERE a.decided_at IS NOT NULL AND a.decision <> 'PENDING'
      UNION ALL
      SELECT 's' || s.id, s.checker_id, u.full_name, u.email,
             'SPEC_' || s.decision, 'request', pr.id, pr.request_id,
             jsonb_build_object('notes', s.review_notes),
             s.created_at
      FROM specification_reviews s
      JOIN purchase_requests pr ON pr.id = s.purchase_request_id
      LEFT JOIN users u ON u.id = s.checker_id`;

    const feed = `WITH feed AS (${source === "activity" ? activityFeed : adminFeed})`;

    const where = [];
    const params = [];
    const add = (sql, value) => { params.push(value); where.push(sql.replace("?", `$${params.length}`)); };

    if (search) {
      params.push(`%${search}%`, String(search).replace(/^#/, ""));
      const like = `$${params.length - 1}`;
      const exact = `$${params.length}`;
      where.push(`(f.action ILIKE ${like} OR f.actor_name ILIKE ${like} OR f.actor_email ILIKE ${like}
                   OR f.target_type ILIKE ${like} OR f.target_ref ILIKE ${like}
                   OR f.details::text ILIKE ${like} OR f.target_id::text = ${exact})`);
    }
    if (action)  add(`f.action = ?`, action);
    if (actorId) add(`f.actor_id = ?`, actorId);
    if (from)    add(`f.created_at >= ?::date`, from);
    if (to)      add(`f.created_at < (?::date + INTERVAL '1 day')`, to);

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [list, count, actions, actors] = await Promise.all([
      query(`${feed} SELECT f.* FROM feed f ${whereSql}
             ORDER BY f.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]),
      query(`${feed} SELECT COUNT(*)::int AS total FROM feed f ${whereSql}`, params),
      query(`${feed} SELECT action, COUNT(*)::int AS count FROM feed GROUP BY action ORDER BY action`),
      query(`${feed} SELECT actor_id AS id, MAX(actor_name) AS name, COUNT(*)::int AS count
             FROM feed WHERE actor_id IS NOT NULL GROUP BY actor_id ORDER BY MAX(actor_name)`),
    ]);

    return {
      log: list.rows,
      total: count.rows[0].total,
      actions: actions.rows,
      actors: actors.rows,
    };
  },

  // ── All Requests (admin view) ─────────────────────────────────────

  async getAllRequests() {
    const { rows } = await query(
      `SELECT r.id, r.request_id, r.status, r.procurement_method, r.funding_source, r.item_type,
              r.department, r.required_date, r.created_at, r.updated_at,
              u.full_name AS requester_name, u.email AS requester_email,
              COALESCE(NULLIF(r.faculty, ''), u.faculty) AS faculty,
              COALESCE(it.item_count, 1)::int AS item_count,
              COALESCE(it.first_item, r.item_name) AS item_name,
              COALESCE(it.total_cost, r.estimated_cost) AS total_cost,
              ca.approver_name AS current_approver_name,
              ca.approver_role AS current_approver_role,
              ap.approved_count, ap.step_count,
              j.job_number, j.status AS job_status, cl.full_name AS clerk_name
       FROM purchase_requests r
       LEFT JOIN users u ON u.id = r.requester_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS item_count,
                (ARRAY_AGG(ri.item_name ORDER BY ri.id))[1] AS first_item,
                SUM(ri.estimated_cost) AS total_cost
         FROM request_items ri WHERE ri.purchase_request_id = r.id
         HAVING COUNT(*) > 0
       ) it ON TRUE
       LEFT JOIN LATERAL (
         SELECT au.full_name AS approver_name, a.approver_role
         FROM approvals a LEFT JOIN users au ON au.id = a.approver_id
         WHERE a.purchase_request_id = r.id AND a.decision = 'PENDING' AND a.is_active
         ORDER BY a.approval_order LIMIT 1
       ) ca ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*) FILTER (WHERE a.decision = 'APPROVED')::int AS approved_count,
                COUNT(*)::int AS step_count
         FROM approvals a WHERE a.purchase_request_id = r.id
       ) ap ON TRUE
       LEFT JOIN jobs j ON j.purchase_request_id = r.id
       LEFT JOIN users cl ON cl.id = j.assigned_clerk_id
       ORDER BY r.created_at DESC`
    );
    return rows;
  },

  async getRequestDetail(id) {
    const { rows } = await query(
      `SELECT r.*, u.full_name AS requester_name, u.email AS requester_email,
              COALESCE(NULLIF(r.faculty, ''), u.faculty) AS faculty,
              sc.full_name AS spec_checker_name
       FROM purchase_requests r
       LEFT JOIN users u ON u.id = r.requester_id
       LEFT JOIN users sc ON sc.id = r.specification_checker_id
       WHERE r.id = $1`,
      [id]
    );
    if (!rows[0]) return null;

    const [items, approvals, reviews, job, files] = await Promise.all([
      query(`SELECT id, item_name, item_type, quantity, estimated_cost
             FROM request_items WHERE purchase_request_id = $1 ORDER BY id`, [id]),
      query(`SELECT a.id, a.approver_role, a.decision, a.comments, a.decided_at, a.is_active,
                    a.approval_order, a.created_at, u.full_name AS approver_name
             FROM approvals a LEFT JOIN users u ON u.id = a.approver_id
             WHERE a.purchase_request_id = $1 ORDER BY a.approval_order, a.id`, [id]),
      query(`SELECT s.id, s.decision, s.review_notes, s.created_at, u.full_name AS checker_name
             FROM specification_reviews s LEFT JOIN users u ON u.id = s.checker_id
             WHERE s.purchase_request_id = $1 ORDER BY s.created_at`, [id]),
      query(`SELECT j.job_number, j.procurement_method, j.status, j.created_at, u.full_name AS clerk_name
             FROM jobs j LEFT JOIN users u ON u.id = j.assigned_clerk_id
             WHERE j.purchase_request_id = $1`, [id]),
      query(`SELECT COUNT(*)::int AS count FROM request_attachments WHERE purchase_request_id = $1`, [id]),
    ]);

    return {
      ...rows[0],
      items: items.rows,
      approvals: approvals.rows,
      spec_reviews: reviews.rows,
      job: job.rows[0] || null,
      attachment_count: files.rows[0].count,
    };
  },

  // ── Item Catalog ──────────────────────────────────────────────────

  async getAllCategories() {
    const { rows } = await query(
      `SELECT
         c.id, c.name, c.item_type, c.description, c.is_active, c.created_at,
         COALESCE(
           json_agg(
             json_build_object(
               'id',          i.id,
               'name',        i.name,
               'description', i.description,
               'is_active',   i.is_active
             ) ORDER BY i.name
           ) FILTER (WHERE i.id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM item_categories c
       LEFT JOIN category_items i ON i.category_id = c.id
       GROUP BY c.id
       ORDER BY c.item_type ASC, c.name ASC`
    );
    return rows;
  },

  async getPublicCatalog() {
    const { rows } = await query(
      `SELECT
         c.id, c.name, c.item_type, c.description,
         COALESCE(
           json_agg(
             json_build_object('id', i.id, 'name', i.name)
             ORDER BY i.name
           ) FILTER (WHERE i.id IS NOT NULL AND i.is_active = true),
           '[]'::json
         ) AS items
       FROM item_categories c
       LEFT JOIN category_items i ON i.category_id = c.id
       WHERE c.is_active = true
       GROUP BY c.id
       ORDER BY c.item_type ASC, c.name ASC`
    );
    return rows;
  },

  async createCategory(name, item_type, description) {
    const { rows } = await query(
      `INSERT INTO item_categories (name, item_type, description)
       VALUES ($1, $2, $3) RETURNING *`,
      [name.trim(), item_type, description || null]
    );
    return rows[0];
  },

  async updateCategory(id, name, item_type, description, is_active) {
    const { rows } = await query(
      `UPDATE item_categories
       SET name=$1, item_type=$2, description=$3, is_active=$4, updated_at=NOW()
       WHERE id=$5 RETURNING *`,
      [name.trim(), item_type, description || null, is_active, id]
    );
    return rows[0];
  },

  async deleteCategory(id) {
    await query(`DELETE FROM item_categories WHERE id=$1`, [id]);
  },

  async addCategoryItem(categoryId, name, description) {
    const { rows } = await query(
      `INSERT INTO category_items (category_id, name, description)
       VALUES ($1, $2, $3) RETURNING *`,
      [categoryId, name.trim(), description || null]
    );
    return rows[0];
  },

  async updateCategoryItem(id, name, description, is_active) {
    const { rows } = await query(
      `UPDATE category_items
       SET name=$1, description=$2, is_active=$3, updated_at=NOW()
       WHERE id=$4 RETURNING *`,
      [name.trim(), description || null, is_active, id]
    );
    return rows[0];
  },

  async deleteCategoryItem(id) {
    await query(`DELETE FROM category_items WHERE id=$1`, [id]);
  },

  // ── Item Type Approvers ───────────────────────────────────────────

  async getAllItemTypeApprovers() {
    const { rows } = await query(
      `SELECT * FROM item_type_approvers ORDER BY item_type ASC`
    );
    return rows;
  },

  async createItemTypeApprover(item_type, approver_role, description) {
    const { rows } = await query(
      `INSERT INTO item_type_approvers (item_type, approver_role, description)
       VALUES ($1, $2, $3) RETURNING *`,
      [item_type.toUpperCase().trim(), approver_role, description || null]
    );
    return rows[0];
  },

  async updateItemTypeApprover(id, approver_role, description, is_active) {
    const { rows } = await query(
      `UPDATE item_type_approvers
       SET approver_role=$2, description=$3, is_active=$4, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [id, approver_role, description || null, is_active]
    );
    return rows[0];
  },

async getAllCustomWorkflows() {
  const { rows } = await query(
    `SELECT w.id, w.requester_id, w.item_type, w.is_active,
            u.full_name AS requester_name, u.email AS requester_email, u.role AS requester_role,
            COALESCE(
              json_agg(
                json_build_object(
                  'step_order', s.step_order,
                  'approver_id', s.approver_id,
                  'approver_name', a.full_name,
                  'approver_email', a.email,
                  'approver_role', a.role
                ) ORDER BY s.step_order
              ) FILTER (WHERE s.id IS NOT NULL),
              '[]'
            ) AS steps,
            w.procurement_method, w.min_cost, w.max_cost,
            w.terminal_stage, w.priority
     FROM custom_workflows w
     JOIN users u ON u.id = w.requester_id
     LEFT JOIN custom_workflow_steps s ON s.workflow_id = w.id
     LEFT JOIN users a ON a.id = s.approver_id
     GROUP BY w.id, u.full_name, u.email, u.role
     ORDER BY u.full_name ASC, w.item_type ASC`
  );
  return rows;
},

async saveCustomWorkflow(requester_id, item_type, approverIds, options = {}) {
  const {
    procurement_method = null,
    min_cost           = null,
    max_cost           = null,
    terminal_stage     = 'SUPPLY_BRANCH',
    priority           = 0,
  } = options;

  // One route per (requester, item type, track). Matched manually rather
  // than with ON CONFLICT because the uniqueness is enforced by an
  // expression index (COALESCE on a nullable column).
  const existing = await query(
    `SELECT id FROM custom_workflows
     WHERE requester_id = $1
       AND COALESCE(item_type, '*') = COALESCE($2, '*')
       AND COALESCE(procurement_method, '') = COALESCE($3, '')
     LIMIT 1`,
    [requester_id, item_type, procurement_method]
  );

  let rows;
  if (existing.rows.length > 0) {
    ({ rows } = await query(
      `UPDATE custom_workflows
       SET is_active = TRUE, min_cost = $2, max_cost = $3,
           terminal_stage = $4, priority = $5, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [existing.rows[0].id, min_cost, max_cost, terminal_stage, priority]
    ));
  } else {
    ({ rows } = await query(
      `INSERT INTO custom_workflows
         (requester_id, item_type, procurement_method, min_cost, max_cost, terminal_stage, priority)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [requester_id, item_type, procurement_method, min_cost, max_cost, terminal_stage, priority]
    ));
  }

  const workflow = rows[0];
  await query(`DELETE FROM custom_workflow_steps WHERE workflow_id = $1`, [workflow.id]);
  for (let i = 0; i < approverIds.length; i++) {
    await query(
      `INSERT INTO custom_workflow_steps (workflow_id, step_order, approver_id) VALUES ($1, $2, $3)`,
      [workflow.id, i + 1, approverIds[i]]
    );
  }
  return workflow;
},

async deleteCustomWorkflow(id) {
  await query(`DELETE FROM custom_workflow_steps WHERE workflow_id = $1`, [id]);
  await query(`DELETE FROM custom_workflows WHERE id = $1`, [id]);
},

/**
 * Picks the workflow route that best fits a request.
 *
 * A condition column set to NULL means "any", so a route with no conditions
 * behaves exactly as routes did before this existed. Where several routes
 * match, the most specific wins: explicit priority first, then a route that
 * names a procurement method over one that does not, then a narrower cost
 * band. That ordering is what lets an admin add
 *   "SQ, up to 200000" -> urgent chain
 * alongside the requester's existing catch-all route without editing it.
 */
async findMatchingWorkflow({ requesterId, itemType, procurementMethod = null, totalCost = 0 }) {
  const { rows } = await query(
    `SELECT id, terminal_stage, procurement_method, min_cost, max_cost, priority
     FROM custom_workflows
     WHERE requester_id = $1
       AND (item_type IS NULL OR item_type = $2)
       AND is_active    = TRUE
       AND (procurement_method IS NULL OR procurement_method = $3)
       AND (min_cost IS NULL OR $4 >= min_cost)
       AND (max_cost IS NULL OR $4 <= max_cost)
     ORDER BY priority DESC,
              (procurement_method IS NOT NULL) DESC,
              (max_cost IS NOT NULL) DESC,
              (item_type IS NOT NULL) DESC,
              id ASC
     LIMIT 1`,
    [requesterId, itemType, procurementMethod, totalCost]
  );
  return rows[0] || null;
},

async getWorkflowStepsById(workflowId) {
  const { rows } = await query(
    `SELECT s.approver_id AS id, u.role, s.step_type, s.step_label, s.step_order
     FROM custom_workflow_steps s
     JOIN users u ON u.id = s.approver_id
     WHERE s.workflow_id = $1
     ORDER BY s.step_order ASC`,
    [workflowId]
  );
  return rows;
},

async getCustomWorkflowSteps(requesterId, itemType) {
  const { rows } = await query(
    `SELECT s.approver_id AS id, u.role
     FROM custom_workflows w
     JOIN custom_workflow_steps s ON s.workflow_id = w.id
     JOIN users u ON u.id = s.approver_id
     WHERE w.requester_id = $1 AND w.item_type = $2 AND w.is_active = TRUE
     ORDER BY s.step_order ASC`,
    [requesterId, itemType]
  );
  return rows;
},
async getAllItemTypes() {
  const { rows } = await query(`SELECT * FROM item_types ORDER BY created_at ASC`);
  return rows;
},

async createItemType(type_key, display_name) {
  const { rows } = await query(
    `INSERT INTO item_types (type_key, display_name) VALUES ($1, $2) RETURNING *`,
    [type_key.toUpperCase().trim(), display_name.trim()]
  );
  return rows[0];
},

async updateItemType(id, display_name, is_active) {
  const { rows } = await query(
    `UPDATE item_types SET display_name = $1, is_active = $2 WHERE id = $3 RETURNING *`,
    [display_name, is_active, id]
  );
  return rows[0];
},

async getItemTypeById(id) {
  const { rows } = await query(`SELECT * FROM item_types WHERE id = $1`, [id]);
  return rows[0];
},

async getItemTypeUsage(typeKey) {
  const tables = {
    categories: "item_categories",
    requests: "purchase_requests",
    request_items: "request_items",
    workflows: "custom_workflows",
    approvers: "item_type_approvers",
  };
  const usage = {};
  for (const [key, table] of Object.entries(tables)) {
    const { rows } = await query(`SELECT to_regclass($1) AS t`, [`public.${table}`]);
    if (!rows[0].t) { usage[key] = 0; continue; }
    const r = await query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE item_type = $1`, [typeKey]);
    usage[key] = r.rows[0].n;
  }
  return usage;
},

async deleteItemType(id) {
  await query(`DELETE FROM item_types WHERE id = $1`, [id]);
},

  // ── Request Number Configs ─────────────────────────────────────────

  async getRequestNumberConfigs() {
    const { rows } = await query(
      `SELECT * FROM request_number_configs ORDER BY faculty_code ASC, department_code ASC`
    );
    return rows;
  },

  // Now scoped by (requester_id, item_type) — each requester can have a
  // separate PR number series per item type.
  async getRequestNumberConfigByRequester(requesterId, itemType) {
    const { rows } = await query(
      `SELECT * FROM request_number_configs WHERE requester_id = $1 AND item_type = $2`,
      [requesterId, itemType]
    );
    return rows[0] || null;
  },

  // All series belonging to a requester (used by the admin UI to offer
  // "reuse an existing series" for a new item type)
  async getRequestNumberConfigsByRequester(requesterId) {
    const { rows } = await query(
      `SELECT * FROM request_number_configs WHERE requester_id = $1 ORDER BY item_type ASC`,
      [requesterId]
    );
    return rows;
  },

  async upsertRequestNumberConfigForRequester(requesterId, itemType, prefix, startSerial) {
    const { rows } = await query(
      `INSERT INTO request_number_configs (requester_id, item_type, faculty_code, department_code, start_serial)
       VALUES ($1, $2, $3, '', $4)
       ON CONFLICT (requester_id, item_type)
       DO UPDATE SET faculty_code = $3, start_serial = $4, updated_at = NOW()
       RETURNING *`,
      [requesterId, itemType, prefix, startSerial]
    );
    return rows[0];
  },

  async getRequestNumberConfig(facultyCode, departmentCode) {
    const { rows } = await query(
      `SELECT * FROM request_number_configs WHERE faculty_code = $1 AND department_code = $2`,
      [facultyCode, departmentCode]
    );
    return rows[0] || null;
  },

  async upsertRequestNumberConfig(facultyCode, departmentCode, startSerial) {
    const { rows } = await query(
      `INSERT INTO request_number_configs (faculty_code, department_code, start_serial)
       VALUES ($1, $2, $3)
       ON CONFLICT (faculty_code, department_code) WHERE requester_id IS NULL
       DO UPDATE SET start_serial = $3, updated_at = NOW()
       RETURNING *`,
      [facultyCode, departmentCode, startSerial]
    );
    return rows[0];
  },

  async deleteRequestNumberConfig(id) {
    await query(`DELETE FROM request_number_configs WHERE id = $1`, [id]);
  },
async getRoleMonitorScope(roleKey) {
  const { rows } = await query(
    `SELECT r.faculty_id, r.department_ids, f.name AS faculty_name
     FROM system_roles r
     LEFT JOIN faculties f ON f.id = r.faculty_id
     WHERE r.role_key = $1 AND r.is_active`,
    [roleKey]
  );
  const role = rows[0];
  if (!role) return { facultyName: null, departments: [] };

  let departments = [];
  const deptIds = Array.isArray(role.department_ids) ? role.department_ids : [];
  if (deptIds.length > 0) {
    const { rows: deptRows } = await query(
      `SELECT name FROM faculty_departments WHERE id = ANY($1::int[]) ORDER BY name`,
      [deptIds]
    );
    departments = deptRows.map(d => d.name);
  }
  return { facultyName: role.faculty_name, departments };
},
};