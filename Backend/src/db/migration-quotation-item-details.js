import { query } from "../config/db.js";

export async function migrateQuotationItemDetails() {
  await query(`ALTER TABLE supplier_item_prices ADD COLUMN IF NOT EXISTS brand TEXT`);
  await query(`ALTER TABLE supplier_item_prices ADD COLUMN IF NOT EXISTS model TEXT`);
  await query(`ALTER TABLE supplier_item_prices ADD COLUMN IF NOT EXISTS country_of_origin TEXT`);
  console.log("Migration complete: supplier_item_prices.brand, model, country_of_origin");
}
