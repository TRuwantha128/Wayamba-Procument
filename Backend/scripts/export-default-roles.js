// Writes the roles currently in your database to src/db/default-roles.json,
// so a fresh installation starts with exactly the same roles and permissions.
//
//   npm run roles:export
//
// Uses the same database settings as the server (Backend/.env).
// Roles in the Trash are left out. IDs are saved as names (location,
// faculty, departments) so they still match on a different database.
import { writeFileSync } from "node:fs";
import { query, pool } from "../src/config/db.js";

const run = async () => {
  const { rows } = await query(`
    SELECT r.*, l.name AS location_name, f.name AS faculty_name
      FROM system_roles r
      LEFT JOIN locations l ON l.id = r.location_id
      LEFT JOIN faculties f ON f.id = r.faculty_id
     WHERE r.deleted_at IS NULL
     ORDER BY r.created_at ASC, r.id ASC
  `);

  const roles = [];
  for (const r of rows) {
    const deptIds = Array.isArray(r.department_ids) ? r.department_ids.map(Number) : [];
    let departmentNames = [];
    if (deptIds.length > 0) {
      const d = await query(
        `SELECT name FROM faculty_departments WHERE id = ANY($1::bigint[]) ORDER BY name`,
        [deptIds],
      );
      departmentNames = d.rows.map((x) => x.name);
    }
    roles.push({
      role_key: r.role_key,
      display_name: r.display_name,
      description: r.description || null,
      permissions: (r.permissions || []).map((p) => String(p).toUpperCase()),
      is_active: r.is_active !== false,
      work_queue_type: r.work_queue_type || null,
      requires_faculty: !!r.requires_faculty,
      location_name: r.location_name || null,
      faculty_name: r.faculty_name || null,
      department_names: departmentNames,
    });
  }

  const file = new URL("../src/db/default-roles.json", import.meta.url);
  writeFileSync(file, JSON.stringify(roles, null, 2) + "\n");
  console.log(`Exported ${roles.length} roles to src/db/default-roles.json`);
  for (const r of roles) console.log(`  ${r.role_key} (${r.permissions.length} permissions)`);
};

run()
  .catch((err) => {
    console.error("Export failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
