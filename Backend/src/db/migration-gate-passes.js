import { query } from "../config/db.js";

// Gate passes for supplier deliveries. The Manage Assistant creates one for a
// purchase order, supply branch confirms it, then the supplier sees it with a
// QR code. Security scans the QR (or types pass number + code) at the gate.
export const migrateGatePasses = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS gate_passes (
      id BIGSERIAL PRIMARY KEY,
      pass_number TEXT NOT NULL UNIQUE,
      po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id),
      delivery_date DATE NOT NULL,
      valid_until DATE NOT NULL,
      time_window TEXT,
      delivery_location TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'CONFIRMED', 'RETURNED', 'CANCELLED')),
      qr_token TEXT NOT NULL UNIQUE,
      verify_code TEXT NOT NULL,
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      confirmed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      confirmed_at TIMESTAMPTZ,
      return_reason TEXT,
      returned_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      returned_at TIMESTAMPTZ,
      cancel_reason TEXT,
      cancelled_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      cancelled_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS gate_passes_po_idx ON gate_passes (po_id)`);
  await query(`CREATE INDEX IF NOT EXISTS gate_passes_supplier_idx ON gate_passes (supplier_id, status)`);
  await query(`
    CREATE TABLE IF NOT EXISTS gate_pass_vehicles (
      id BIGSERIAL PRIMARY KEY,
      gate_pass_id BIGINT NOT NULL REFERENCES gate_passes(id) ON DELETE CASCADE,
      vehicle_number TEXT NOT NULL,
      vehicle_type TEXT,
      driver_name TEXT NOT NULL,
      driver_nic TEXT,
      driver_mobile TEXT,
      entered_at TIMESTAMPTZ,
      exited_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS gate_pass_vehicles_pass_idx ON gate_pass_vehicles (gate_pass_id)`);
};
