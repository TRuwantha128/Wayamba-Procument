import { query } from "../config/db.js";

// Online quotations from the supplier portal. Prices go into the same
// tables the Manage Assistant uses (supplier_item_prices, job_suppliers,
// quotation_documents); this keeps what only the portal collects.
export const migrateSupplierQuotations = async () => {
  await query(`
    ALTER TABLE quotation_requests
      ADD COLUMN IF NOT EXISTS requested_delivery_date DATE,
      ADD COLUMN IF NOT EXISTS additional_notes TEXT,
      ADD COLUMN IF NOT EXISTS late_allowed_until DATE,
      ADD COLUMN IF NOT EXISTS late_allowed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS late_allowed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS late_reason TEXT
  `);
  // Each supplier's own quotation letter (PDF), made when the letters are sent.
  await query(`
    ALTER TABLE quotation_requests
      ADD COLUMN IF NOT EXISTS letter_file_path TEXT,
      ADD COLUMN IF NOT EXISTS letter_file_name TEXT
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_quotation_submissions (
      job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      account_id BIGINT REFERENCES supplier_accounts(id) ON DELETE SET NULL,
      vat_number TEXT,
      validity TEXT,
      warranty TEXT,
      delivery_period TEXT,
      supplier_notes TEXT,
      submit_count INTEGER NOT NULL DEFAULT 1,
      first_submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (job_id, supplier_id)
    )
  `);
};
