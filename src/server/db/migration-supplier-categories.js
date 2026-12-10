import { query } from "../config/db.js";
import { SUPPLIER_CATEGORIES } from "../services/supplierService.js";

// Supplier categories used to be a fixed list in the code. They now live in
// a table so supply branch can add, rename and delete them. The old list and
// every category already used by a supplier or job are kept, so nothing
// existing loses its category.
export const migrateSupplierCategories = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_categories (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  for (const name of SUPPLIER_CATEGORIES) {
    await query(`INSERT INTO supplier_categories (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [name]);
  }

  await query(`
    INSERT INTO supplier_categories (name)
    SELECT DISTINCT TRIM(category) FROM suppliers
     WHERE category IS NOT NULL AND TRIM(category) <> ''
    ON CONFLICT (name) DO NOTHING
  `);

  await query(`
    INSERT INTO supplier_categories (name)
    SELECT DISTINCT TRIM(supplier_category) FROM jobs
     WHERE supplier_category IS NOT NULL AND TRIM(supplier_category) <> ''
    ON CONFLICT (name) DO NOTHING
  `);
};
