import { query } from "../config/db.js";

// New permissions for supplier work, so the admin can give them to any role
// (for example a Manage Assistant):
//   SUPPLIER_PORTAL    supplier logins, registrations, messages, late quotations
//   GATE_PASS_CREATE   make gate passes (they wait for approval)
//   GATE_PASS_APPROVE  approve gate passes and send them to the supplier
// Runs once: roles that already did this work get the matching permissions.
// After that the admin decides (Admin → Roles); this never runs again.
const DONE_KEY = "perm_seed_supplier_work_v1";

const SUPPLY_BRANCH = ["VIEW_PROCUREMENT", "MANAGE_SUPPLIERS", "MANAGE_QUOTATIONS"];
const DELIVERY = ["MANAGE_DELIVERY", "MANAGE_PURCHASE_ORDERS"];

export const migrateSupplierPermissions = async () => {
  const done = await query(`SELECT 1 FROM system_settings WHERE setting_key = $1`, [DONE_KEY]);
  if (done.rowCount) return;

  const { rows } = await query(`SELECT id, permissions FROM system_roles`);
  for (const role of rows) {
    const perms = (Array.isArray(role.permissions) ? role.permissions : []).map((p) => String(p).toUpperCase());
    const add = new Set();
    if (perms.some((p) => SUPPLY_BRANCH.includes(p))) ["SUPPLIER_PORTAL", "GATE_PASS_CREATE", "GATE_PASS_APPROVE"].forEach((p) => add.add(p));
    if (perms.some((p) => DELIVERY.includes(p))) add.add("GATE_PASS_CREATE");
    const missing = [...add].filter((p) => !perms.includes(p));
    if (missing.length) {
      await query(`UPDATE system_roles SET permissions = $2::jsonb WHERE id = $1`, [role.id, JSON.stringify([...perms, ...missing])]);
    }
  }

  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description)
     VALUES ($1, 'done', 'Supplier portal and gate pass permissions were given to existing roles')
     ON CONFLICT (setting_key) DO NOTHING`,
    [DONE_KEY],
  );
  console.log("Supplier work permissions added to existing roles.");
};
