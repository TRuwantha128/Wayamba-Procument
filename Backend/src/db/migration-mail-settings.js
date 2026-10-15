import { query } from "../config/db.js";

// One row (id = 1) holding the outgoing email account. Kept out of
// system_settings because /admin/settings/public returns that whole table.
export const migrateMailSettings = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS mail_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      host TEXT,
      port INTEGER,
      security TEXT NOT NULL DEFAULT 'starttls' CHECK (security IN ('ssl', 'starttls', 'none')),
      username TEXT,
      password_enc TEXT,
      from_name TEXT,
      from_email TEXT,
      reply_to TEXT,
      updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`INSERT INTO mail_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);
};
