import { query } from "../config/db.js";

export const migrateRepeatOrders = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS repeat_orders (
      job_id BIGINT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
      reason TEXT NOT NULL,
      report_data JSONB NOT NULL,
      window_months INTEGER NOT NULL,
      requested_by BIGINT REFERENCES users(id),
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      approved_by BIGINT REFERENCES users(id),
      approved_at TIMESTAMPTZ,
      decision_notes TEXT
    );
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_repeat_orders_status ON repeat_orders(status)`);

  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description)
     VALUES ('repeat_order_months', '6', 'How many months back Supply Branch can repeat a previous purchase order')
     ON CONFLICT (setting_key) DO NOTHING`
  );
  await query(
    `INSERT INTO system_settings (setting_key, setting_value, description)
     VALUES ('repeat_order_max_total', '0', 'Highest total allowed for one repeat order (0 means no limit)')
     ON CONFLICT (setting_key) DO NOTHING`
  );

  console.log("Migration complete: repeat orders");
};

export default migrateRepeatOrders;
