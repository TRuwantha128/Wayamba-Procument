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
ORDER BY r.created_at ASC`
  );
  return rows;
},

async createRole(role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids) {
  const { rows } = await query(
    `INSERT INTO system_roles (role_key, display_name, description, permissions, location_id, work_queue_type, faculty_id, department_ids)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [role_key, display_name, description || null, JSON.stringify(permissions || []), location_id || null, work_queue_type || null, faculty_id || null, JSON.stringify(department_ids || [])]
  );
  return rows[0];
},

async updateRole(id, display_name, description, permissions, is_active, location_id, work_queue_type, faculty_id, department_ids) {
  const { rows } = await query(
    `UPDATE system_roles SET display_name = $1, description = $2,
     permissions = $3, is_active = $4, location_id = $5, work_queue_type = $6, faculty_id = $7, department_ids = $8 WHERE id = $9 RETURNING *`,
    [display_name, description, JSON.stringify(permissions || []), is_active, location_id || null, work_queue_type || null, faculty_id || null, JSON.stringify(department_ids || []), id]
  );
  return rows[0];
},
async deleteRole(id) {
  await query(`DELETE FROM system_roles WHERE id = $1`, [id]);
},
async getRoleById(id) {
  const { rows } = await query(`SELECT * FROM system_roles WHERE id = $1`, [id]);
  return rows[0] || null;
},

async countUsersByRole(roleKey) {
  const { rows } = await query(
    `SELECT COUNT(*) FROM users WHERE role = $1 AND status != 'rejected'`,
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
       FROM purchase_requests r
       LEFT JOIN users u ON u.id = r.requester_id
       ORDER BY r.created_at DESC`
    );
    return rows;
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
            ) AS steps
     FROM custom_workflows w
     JOIN users u ON u.id = w.requester_id
     LEFT JOIN custom_workflow_steps s ON s.workflow_id = w.id
     LEFT JOIN users a ON a.id = s.approver_id
     GROUP BY w.id, u.full_name, u.email, u.role
     ORDER BY u.full_name ASC, w.item_type ASC`
  );
  return rows;
},

async saveCustomWorkflow(requester_id, item_type, approverIds) {
  const { rows } = await query(
    `INSERT INTO custom_workflows (requester_id, item_type)
     VALUES ($1, $2)
     ON CONFLICT (requester_id, item_type) DO UPDATE SET is_active = TRUE, updated_at = NOW()
     RETURNING *`,
    [requester_id, item_type]
  );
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