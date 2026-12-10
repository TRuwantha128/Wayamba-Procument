import { query } from "../config/db.js";

// Security gate app.
// - security_accounts: one login per university gate, made by the supply branch.
// - security_sessions: every sign-in, with the name of the guard on duty.
// - gate_pass_scans: every check, entry and exit at the gate.
export const migrateSecurityGates = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS security_accounts (
      id BIGSERIAL PRIMARY KEY,
      gate_name TEXT NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      token_version INT NOT NULL DEFAULT 1,
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS security_accounts_username_uq ON security_accounts (LOWER(username))`);
  await query(`
    CREATE TABLE IF NOT EXISTS security_sessions (
      id BIGSERIAL PRIMARY KEY,
      account_id BIGINT NOT NULL REFERENCES security_accounts(id) ON DELETE CASCADE,
      guard_name TEXT NOT NULL,
      ip TEXT,
      device TEXT,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ended_at TIMESTAMPTZ
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS security_sessions_account_idx ON security_sessions (account_id, started_at DESC)`);
  await query(`
    CREATE TABLE IF NOT EXISTS gate_pass_scans (
      id BIGSERIAL PRIMARY KEY,
      account_id BIGINT REFERENCES security_accounts(id) ON DELETE SET NULL,
      session_id BIGINT REFERENCES security_sessions(id) ON DELETE SET NULL,
      gate_name TEXT,
      guard_name TEXT,
      gate_pass_id BIGINT REFERENCES gate_passes(id) ON DELETE SET NULL,
      vehicle_id BIGINT REFERENCES gate_pass_vehicles(id) ON DELETE SET NULL,
      vehicle_number TEXT,
      action TEXT NOT NULL CHECK (action IN ('CHECK', 'ENTER', 'EXIT')),
      result TEXT NOT NULL,
      entered_code TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS gate_pass_scans_created_idx ON gate_pass_scans (created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS gate_pass_scans_session_idx ON gate_pass_scans (session_id, gate_pass_id)`);
  await query(`CREATE INDEX IF NOT EXISTS gate_pass_scans_pass_idx ON gate_pass_scans (gate_pass_id)`);
  await query(`
    ALTER TABLE gate_pass_vehicles
      ADD COLUMN IF NOT EXISTS entered_gate TEXT,
      ADD COLUMN IF NOT EXISTS entered_guard TEXT,
      ADD COLUMN IF NOT EXISTS exited_gate TEXT,
      ADD COLUMN IF NOT EXISTS exited_guard TEXT
  `);
};

// New permission SECURITY_ACCOUNTS (make and manage gate logins).
// Runs once: roles that approve gate passes (the supply branch) get it.
// After that the admin decides (Admin → Roles).
const DONE_KEY = "perm_seed_security_accounts_v1";

export const migrateSecurityPermission = async () => {
  const done = await query(`SELECT 1 FROM system_settings WHERE setting_key = $1`, [DONE_KEY]);
  if (done.rowCount) return;
  const { rows } = await query(`SELECT id, permissions FROM system_roles`);
  for (const role of rows) {
    const perms = (Array.isArray(role.permissions) ? role.permissions : []).map((p) => String(p).toUpperCase());
    if (perms.includes("GATE_PASS_APPROVE") && !perms.includes("SECURITY_ACCOUNTS")) {
      await query(`UPDATE system_roles SET permissions = $2::jsonb WHERE id = $1`, [role.id, JSON.stringify([...perms, "SECURITY_ACCOUNTS"])]);
    }
  }
  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description)
     VALUES ($1, 'done', 'Security gate account permission was given to existing roles')
     ON CONFLICT (setting_key) DO NOTHING`,
    [DONE_KEY],
  );
  console.log("Security gate permission added to existing roles.");
};
