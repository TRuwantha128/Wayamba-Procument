import { query } from "../config/db.js";

// Phone notifications for suppliers.
//   push_settings          : one row. Web push keys (made automatically) and the
//                            optional Firebase account used by the Android / iPhone apps.
//   supplier_push_devices  : each browser, installed web app or phone app that
//                            turned notifications on.
export const migrateSupplierPush = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS push_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      vapid_public_key TEXT,
      vapid_private_key_enc TEXT,
      fcm_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      fcm_project_id TEXT,
      fcm_client_email TEXT,
      fcm_private_key_enc TEXT,
      updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`INSERT INTO push_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);

  await query(`
    CREATE TABLE IF NOT EXISTS supplier_push_devices (
      id BIGSERIAL PRIMARY KEY,
      account_id BIGINT NOT NULL REFERENCES supplier_accounts(id) ON DELETE CASCADE,
      platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT,
      auth TEXT,
      user_agent TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_sent_at TIMESTAMPTZ,
      last_error TEXT
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_push_devices_account_idx ON supplier_push_devices (account_id)`);

  // The same alerts, kept as a list the supplier can open in the portal (bell icon).
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_notifications (
      id BIGSERIAL PRIMARY KEY,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT,
      url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      read_at TIMESTAMPTZ
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_notifications_supplier_idx ON supplier_notifications (supplier_id, created_at DESC)`);
};
