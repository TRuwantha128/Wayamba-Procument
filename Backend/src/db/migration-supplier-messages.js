import { query } from "../config/db.js";

// Messages from supply branch to suppliers (one message, many recipients),
// supplier replies, and the files attached to either.
export const migrateSupplierMessages = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_messages (
      id BIGSERIAL PRIMARY KEY,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      audience_type TEXT NOT NULL CHECK (audience_type IN ('all', 'category', 'selected')),
      audience_category TEXT,
      sent_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_message_recipients (
      message_id BIGINT NOT NULL REFERENCES supplier_messages(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      email TEXT,
      emailed_at TIMESTAMPTZ,
      email_error TEXT,
      read_at TIMESTAMPTZ,
      PRIMARY KEY (message_id, supplier_id)
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_message_recipients_supplier_idx ON supplier_message_recipients (supplier_id, read_at)`);
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_message_replies (
      id BIGSERIAL PRIMARY KEY,
      message_id BIGINT NOT NULL REFERENCES supplier_messages(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      account_id BIGINT REFERENCES supplier_accounts(id) ON DELETE SET NULL,
      body TEXT NOT NULL,
      staff_read_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_message_replies_message_idx ON supplier_message_replies (message_id, created_at)`);
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_message_files (
      id BIGSERIAL PRIMARY KEY,
      message_id BIGINT NOT NULL REFERENCES supplier_messages(id) ON DELETE CASCADE,
      reply_id BIGINT REFERENCES supplier_message_replies(id) ON DELETE CASCADE,
      file_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT,
      file_size BIGINT,
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS supplier_message_files_message_idx ON supplier_message_files (message_id)`);
};
