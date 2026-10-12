import { query } from "../config/db.js";

export const migrateUrgentProcurement = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS urgent_procurements (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL UNIQUE REFERENCES purchase_requests(id) ON DELETE CASCADE,
      supplier_name TEXT,
      supplier_phone TEXT,
      supplier_email TEXT,
      supplier_address TEXT,
      quotation_ref TEXT,
      quotation_date DATE,
      quotation_amount NUMERIC(14,2),
      quotation_recorded_at TIMESTAMPTZ,
      delivered_on DATE,
      delivery_note_ref TEXT,
      delivery_remarks TEXT,
      delivery_recorded_at TIMESTAMPTZ,
      submitted_at TIMESTAMPTZ,
      submitted_by BIGINT REFERENCES users(id),
      return_reason TEXT,
      returned_at TIMESTAMPTZ,
      returned_by BIGINT REFERENCES users(id),
      po_number TEXT,
      po_date DATE,
      po_amount NUMERIC(14,2),
      po_notes TEXT,
      po_generated_at TIMESTAMPTZ,
      po_generated_by BIGINT REFERENCES users(id),
      completed_at TIMESTAMPTZ,
      completed_by BIGINT REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    ALTER TABLE urgent_procurements
      ADD COLUMN IF NOT EXISTS receipt_confirmed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS receipt_confirmed_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS assigned_clerk_id BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS assigned_by BIGINT REFERENCES users(id);
  `);

  await query(`
    ALTER TABLE urgent_procurements
      ADD COLUMN IF NOT EXISTS supplier_id BIGINT REFERENCES suppliers(id),
      ADD COLUMN IF NOT EXISTS vat_percentage NUMERIC(5,2),
      ADD COLUMN IF NOT EXISTS po_campus TEXT,
      ADD COLUMN IF NOT EXISTS po_delivery_location TEXT,
      ADD COLUMN IF NOT EXISTS po_requesting_office TEXT,
      ADD COLUMN IF NOT EXISTS po_requesting_office_title TEXT,
      ADD COLUMN IF NOT EXISTS po_contact_phone TEXT,
      ADD COLUMN IF NOT EXISTS po_supply_days INTEGER,
      ADD COLUMN IF NOT EXISTS po_delivery_deadline DATE,
      ADD COLUMN IF NOT EXISTS po_payment_terms TEXT,
      ADD COLUMN IF NOT EXISTS po_items JSONB,
      ADD COLUMN IF NOT EXISTS voucher_id BIGINT;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS urgent_procurement_items (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      request_item_id BIGINT NOT NULL UNIQUE REFERENCES request_items(id) ON DELETE CASCADE,
      unit_price NUMERIC(14,2),
      updated_by BIGINT REFERENCES users(id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS urgent_procurement_files (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('QUOTATION', 'DELIVERY', 'PO')),
      file_path TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT,
      file_size BIGINT,
      uploaded_by BIGINT REFERENCES users(id),
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_urgent_files_request
      ON urgent_procurement_files(purchase_request_id);
  `);

  console.log("Migration complete: urgent procurement");
};

export default migrateUrgentProcurement;
