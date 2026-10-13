import { existsSync, readFileSync } from "node:fs";
import { query } from "../config/db.js";

// Default item catalog (IT, NON-IT categories and their items) that a new
// installation starts with. The list lives in default-item-catalog.json
// (regenerate it from a working database with `npm run catalog:export`).
//
// Rules:
//   - Runs only once per database. After that the admin owns the catalog:
//     edits, deactivations and deletions are kept and nothing comes back
//     on restart.
//   - A category is added only if no category with the same name and item
//     type exists. An item is added only if its category has no item with
//     the same name. Existing rows are never changed.
const SEED_ACTION = "SEED_DEFAULT_ITEM_CATALOG";

export const migrateDefaultItemCatalog = async () => {
  const file = new URL("./default-item-catalog.json", import.meta.url);
  if (!existsSync(file)) {
    console.log("Migration skipped: default item catalog (default-item-catalog.json not found)");
    return;
  }

  const { rows: tables } = await query(
    `SELECT to_regclass('public.item_categories') AS cats, to_regclass('public.category_items') AS items`,
  );
  if (!tables[0].cats || !tables[0].items) {
    console.log("Migration skipped: default item catalog (catalog tables not found)");
    return;
  }

  const seeded = await query(`SELECT 1 FROM admin_audit_log WHERE action = $1 LIMIT 1`, [SEED_ACTION]);
  if (seeded.rowCount > 0) return;

  const catalog = JSON.parse(readFileSync(file, "utf8"));
  const types = Array.isArray(catalog.item_types) ? catalog.item_types : [];
  const categories = Array.isArray(catalog.categories) ? catalog.categories : [];

  for (const t of types) {
    if (!t.type_key) continue;
    await query(
      `INSERT INTO item_types (type_key, display_name, is_active)
       VALUES ($1, $2, $3)
       ON CONFLICT (type_key) DO NOTHING`,
      [t.type_key, t.display_name || t.type_key, t.is_active !== false],
    );
  }

  let addedCategories = 0;
  let addedItems = 0;

  for (const c of categories) {
    if (!c.name || !c.item_type) continue;

    let categoryId;
    const found = await query(
      `SELECT id FROM item_categories WHERE LOWER(name) = LOWER($1) AND item_type = $2 ORDER BY id LIMIT 1`,
      [c.name.trim(), c.item_type],
    );
    if (found.rows[0]) {
      categoryId = found.rows[0].id;
    } else {
      const created = await query(
        `INSERT INTO item_categories (name, item_type, description, is_active)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [c.name.trim(), c.item_type, c.description || null, c.is_active !== false],
      );
      categoryId = created.rows[0].id;
      addedCategories++;
    }

    for (const i of Array.isArray(c.items) ? c.items : []) {
      if (!i.name) continue;
      const exists = await query(
        `SELECT 1 FROM category_items WHERE category_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1`,
        [categoryId, i.name.trim()],
      );
      if (exists.rowCount > 0) continue;
      await query(
        `INSERT INTO category_items (category_id, name, description, is_active)
         VALUES ($1, $2, $3, $4)`,
        [categoryId, i.name.trim(), i.description || null, i.is_active !== false],
      );
      addedItems++;
    }
  }

  await query(
    `INSERT INTO admin_audit_log (admin_id, action, target_type, details)
     VALUES (NULL, $1, 'system', $2::jsonb)`,
    [SEED_ACTION, JSON.stringify({ categories: addedCategories, items: addedItems })],
  );

  console.log(`Default item catalog: ${addedCategories} categories and ${addedItems} items added`);
};
