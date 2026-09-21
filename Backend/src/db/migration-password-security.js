import { query } from "../config/db.js";

export const migratePasswordSecurity = async () => {
  await query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at TIMESTAMPTZ,
      resolved_by BIGINT REFERENCES users(id)
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_password_reset_requests_status
      ON password_reset_requests(status);
  `);

  console.log("Migration complete: password security");
};

export default migratePasswordSecurity;
