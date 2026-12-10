import { readFileSync } from "node:fs";
import { query } from "../config/db.js";

// Built-in roles that every installation should start with.
// The list lives in default-roles.json (regenerate it from a working
// database with `npm run roles:export`).
//
// Rules:
//   - A default role is inserted only if no role with that role_key exists
//     (active, inactive or in the Trash). Existing roles are never changed,
//     so edits made by the admin are kept.
//   - Each role_key is seeded at most once per database. If the admin later
//     deletes a default role permanently, it does NOT come back on restart.
//   - Roles the admin creates manually are untouched.
const SEED_ACTION = "SEED_DEFAULT_ROLES";

const loadDefaultRoles = () => {
  const file = new URL("./default-roles.json", import.meta.url);
  const roles = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(roles)) throw new Error("default-roles.json must be an array");
  return roles;
};

const resolveLocationId = async (name) => {
  if (!name) return null;
  const found = await query(
    `SELECT id FROM locations WHERE LOWER(name) = LOWER($1) ORDER BY id LIMIT 1`,
    [name.trim()],
  );
  if (found.rows[0]) return found.rows[0].id;
  const created = await query(`INSERT INTO locations (name) VALUES ($1) RETURNING id`, [name.trim()]);
  return created.rows[0].id;
};

const resolveFacultyId = async (name) => {
  if (!name) return null;
  const { rows } = await query(
    `SELECT id FROM faculties WHERE LOWER(name) = LOWER($1) ORDER BY id LIMIT 1`,
    [name.trim()],
  );
  return rows[0]?.id || null;
};

const resolveDepartmentIds = async (facultyId, names) => {
  if (!facultyId || !Array.isArray(names) || names.length === 0) return [];
  const { rows } = await query(
    `SELECT id FROM faculty_departments
      WHERE faculty_id = $1 AND UPPER(name) = ANY($2::text[])
      ORDER BY id`,
    [facultyId, names.map((n) => String(n).toUpperCase().trim())],
  );
  return rows.map((r) => Number(r.id));
};

export const migrateDefaultRoles = async () => {
  const defaults = loadDefaultRoles();

  const { rows: seededRows } = await query(
    `SELECT DISTINCT jsonb_array_elements_text(details->'role_keys') AS role_key
       FROM admin_audit_log
      WHERE action = $1`,
    [SEED_ACTION],
  );
  const alreadySeeded = new Set(seededRows.map((r) => r.role_key));

  const handled = [];
  const inserted = [];

  for (const role of defaults) {
    const roleKey = String(role.role_key || "").toUpperCase().trim();
    if (!roleKey || alreadySeeded.has(roleKey)) continue;

    const exists = await query(`SELECT 1 FROM system_roles WHERE role_key = $1`, [roleKey]);
    if (exists.rowCount === 0) {
      const locationId = await resolveLocationId(role.location_name);
      const facultyId = await resolveFacultyId(role.faculty_name);
      const departmentIds = await resolveDepartmentIds(facultyId, role.department_names);
      const permissions = (role.permissions || []).map((p) => String(p).toUpperCase().trim());

      const result = await query(
        `INSERT INTO system_roles
           (role_key, display_name, description, permissions, is_active,
            location_id, work_queue_type, faculty_id, department_ids, requires_faculty)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (role_key) DO NOTHING`,
        [
          roleKey,
          role.display_name || roleKey,
          role.description || null,
          JSON.stringify(permissions),
          role.is_active !== false,
          locationId,
          role.work_queue_type || null,
          facultyId,
          JSON.stringify(departmentIds),
          !!role.requires_faculty,
        ],
      );
      if (result.rowCount > 0) inserted.push(roleKey);
    }
    handled.push(roleKey);
  }

  if (handled.length > 0) {
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, details)
       VALUES (NULL, $1, 'system', $2::jsonb)`,
      [SEED_ACTION, JSON.stringify({ role_keys: handled, inserted })],
    );
  }

  if (inserted.length > 0) {
    console.log(`Default roles created: ${inserted.join(", ")}`);
  }
};
