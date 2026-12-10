import { query } from "../config/db.js";

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

export const migratePurchaseOrderFields = async () => {
  if (!(await tableExists("purchase_orders"))) {
    console.log("Migration skipped: purchase_order_fields (purchase_orders not found)");
    return;
  }

  await query(`
    ALTER TABLE purchase_orders
      ADD COLUMN IF NOT EXISTS university_campus TEXT,
      ADD COLUMN IF NOT EXISTS requesting_office_title TEXT,
      ADD COLUMN IF NOT EXISTS contact_phone TEXT,
      ADD COLUMN IF NOT EXISTS supply_days INTEGER,
      ADD COLUMN IF NOT EXISTS vat_percentage NUMERIC(5,2)
  `);

  await query(`UPDATE purchase_orders SET supply_days = 30 WHERE supply_days IS NULL`);
};
