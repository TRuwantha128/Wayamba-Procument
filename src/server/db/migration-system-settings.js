import { query } from "../config/db.js";

/**
 * Simple key/value store for system-wide feature switches the admin can
 * flip at runtime. Values are stored as text and interpreted by the caller
 * so new settings can be added without another migration.
 */
export const migrateSystemSettings = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS system_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      description TEXT,
      updated_by BIGINT REFERENCES users(id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Seeded on first run only — ON CONFLICT keeps an admin's later choice.
  await query(`
    INSERT INTO system_settings (setting_key, setting_value, description)
    VALUES ($1, $2, $3)
    ON CONFLICT (setting_key) DO NOTHING
  `, [
    "messaging_enabled",
    "true",
    "Show the internal messaging feature and allow users to send messages",
  ]);

  console.log("Migration complete: system_settings");
};

export default migrateSystemSettings;
