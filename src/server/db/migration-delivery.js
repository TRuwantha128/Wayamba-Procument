import { query } from "../config/db.js";

export const migrateDelivery = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS delivery_confirmations (
      id BIGSERIAL PRIMARY KEY,
      po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      token TEXT NOT NULL UNIQUE,
      token_used BOOLEAN NOT NULL DEFAULT FALSE,
      quantity_delivered INTEGER NOT NULL,
      delivery_date DATE NOT NULL,
      remarks TEXT,
      acceptance_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
      confirmed_by_name TEXT,
      confirmed_by_email TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'DELIVERED', 'ACCEPTED')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS delivery_notes (
      id BIGSERIAL PRIMARY KEY,
      delivery_confirmation_id BIGINT NOT NULL
        REFERENCES delivery_confirmations(id) ON DELETE CASCADE,
      po_id BIGINT NOT NULL REFERENCES purchase_orders(id),
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      note_number TEXT NOT NULL UNIQUE,
      supplier_name TEXT NOT NULL,
      department TEXT NOT NULL,
      item_details JSONB NOT NULL DEFAULT '[]'::jsonb,
      quantities_delivered JSONB NOT NULL DEFAULT '[]'::jsonb,
      delivery_date DATE NOT NULL,
      confirmed_by TEXT NOT NULL,
      remarks TEXT,
      generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_delivery_confirmations_po_id
      ON delivery_confirmations(po_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_confirmations_token
      ON delivery_confirmations(token);
    CREATE INDEX IF NOT EXISTS idx_delivery_confirmations_job_id
      ON delivery_confirmations(job_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_notes_po_id
      ON delivery_notes(po_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_notes_job_id
      ON delivery_notes(job_id);
  `);

  console.log("Delivery migration complete.");
};