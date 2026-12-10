import { query } from "../config/db.js";

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

export const migrateDeliveryLines = async () => {
  if (!(await tableExists("purchase_orders"))) {
    console.log("Migration skipped: delivery_lines (purchase_orders not found)");
    return;
  }

  await query(`
    ALTER TABLE purchase_orders
      ADD COLUMN IF NOT EXISTS short_closed BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS short_close_reason TEXT,
      ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS closed_by BIGINT REFERENCES users(id)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS delivery_lines (
      id BIGSERIAL PRIMARY KEY,
      po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      requester_id BIGINT NOT NULL REFERENCES users(id),
      token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PARTIAL', 'COMPLETE', 'CLOSED')),
      sent_count INTEGER NOT NULL DEFAULT 0,
      last_sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (po_id, requester_id)
    )
  `);

  await query(`ALTER TABLE delivery_notes ADD COLUMN IF NOT EXISTS requesting_office TEXT`);

  await query(`
    CREATE TABLE IF NOT EXISTS payment_vouchers (
      id BIGSERIAL PRIMARY KEY,
      voucher_number TEXT NOT NULL UNIQUE,
      job_id BIGINT REFERENCES jobs(id),
      po_id BIGINT REFERENCES purchase_orders(id),
      delivery_note_id BIGINT,
      supplier_name TEXT,
      supplier_code TEXT,
      invoice_reference TEXT,
      delivery_note_reference TEXT,
      po_number TEXT,
      job_number TEXT,
      payable_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
      department TEXT,
      voucher_date DATE NOT NULL DEFAULT CURRENT_DATE,
      generated_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    ALTER TABLE payment_vouchers
      ADD COLUMN IF NOT EXISTS po_id BIGINT,
      ADD COLUMN IF NOT EXISTS supplier_name TEXT,
      ADD COLUMN IF NOT EXISTS supplier_code TEXT,
      ADD COLUMN IF NOT EXISTS invoice_reference TEXT,
      ADD COLUMN IF NOT EXISTS delivery_note_reference TEXT,
      ADD COLUMN IF NOT EXISTS po_number TEXT,
      ADD COLUMN IF NOT EXISTS job_number TEXT,
      ADD COLUMN IF NOT EXISTS department TEXT,
      ADD COLUMN IF NOT EXISTS line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS is_partial BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS raised_by_user BIGINT,
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS delivery_receipts (
      id BIGSERIAL PRIMARY KEY,
      line_id BIGINT NOT NULL REFERENCES delivery_lines(id) ON DELETE CASCADE,
      po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      requester_id BIGINT NOT NULL REFERENCES users(id),
      delivery_note_id BIGINT,
      voucher_id BIGINT,
      receipt_date DATE NOT NULL,
      received_by_name TEXT NOT NULL,
      supplier_reference TEXT,
      remarks TEXT,
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_delivery_lines_po ON delivery_lines(po_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_lines_requester ON delivery_lines(requester_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_receipts_po ON delivery_receipts(po_id);
    CREATE INDEX IF NOT EXISTS idx_delivery_receipts_line ON delivery_receipts(line_id);
  `);

  console.log("Delivery lines migration complete.");
};
