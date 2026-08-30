import { query } from "../config/db.js";

export async function migrateSupplierItemVat() {
  await query(`
    ALTER TABLE supplier_item_prices
    ADD COLUMN IF NOT EXISTS vat_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
  `);
  await query(`
    ALTER TABLE supplier_item_prices
    ADD COLUMN IF NOT EXISTS vat_received BOOLEAN NOT NULL DEFAULT FALSE
  `);
  console.log("Migration complete: supplier_item_prices.vat_percentage, vat_received");
}