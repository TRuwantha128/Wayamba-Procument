import { query } from "../config/db.js";

// Supplier portal logins. One login per supplier company.
//   source = 'created'    : supply branch created the login for an existing supplier
//   source = 'registered' : the supplier registered; the company details wait here
//                           until supply branch approves (supplier_id is set then)
export const migrateSupplierPortal = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_accounts (
      id BIGSERIAL PRIMARY KEY,
      supplier_id BIGINT UNIQUE REFERENCES suppliers(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'active', 'disabled', 'rejected')),
      source TEXT NOT NULL DEFAULT 'created' CHECK (source IN ('created', 'registered')),
      must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
      company_name TEXT,
      business_reg_no TEXT,
      category TEXT,
      contact_person TEXT,
      mobile_no TEXT,
      address TEXT,
      rejection_reason TEXT,
      token_version INTEGER NOT NULL DEFAULT 0,
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TIMESTAMPTZ,
      last_login_at TIMESTAMPTZ,
      password_changed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS supplier_accounts_email_open_key
      ON supplier_accounts (LOWER(email)) WHERE status <> 'rejected'
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_accounts_status_idx ON supplier_accounts (status)`);

  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description)
     VALUES ('supplier_self_registration', 'false', 'Allow suppliers to register on the supplier portal (supply branch approves every account)')
     ON CONFLICT (setting_key) DO NOTHING`,
  );
};
