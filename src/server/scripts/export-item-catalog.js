// Writes the item catalog currently in your database (IT, NON-IT and any
// other item types, with their categories and items) to
// src/db/default-item-catalog.json, so a new installation starts with the
// same catalog.
//
//   npm run catalog:export
//
// Uses the same database settings as the server (Backend/.env).
import { writeFileSync } from "node:fs";
import { query, pool } from "../src/config/db.js";

const run = async () => {
  const categories = (await query(`
    SELECT id, name, item_type, description, is_active
      FROM item_categories
     ORDER BY item_type ASC, name ASC, id ASC
  `)).rows;

  const items = (await query(`
    SELECT category_id, name, description, is_active
      FROM category_items
     ORDER BY name ASC, id ASC
  `)).rows;

  const usedTypes = [...new Set(categories.map((c) => c.item_type))];
  const types = usedTypes.length
    ? (await query(
        `SELECT type_key, display_name, is_active FROM item_types WHERE type_key = ANY($1::text[]) ORDER BY type_key`,
        [usedTypes],
      )).rows
    : [];

  const catalog = {
    item_types: types.map((t) => ({
      type_key: t.type_key,
      display_name: t.display_name,
      is_active: t.is_active !== false,
    })),
    categories: categories.map((c) => ({
      name: c.name,
      item_type: c.item_type,
      description: c.description || null,
      is_active: c.is_active !== false,
      items: items
        .filter((i) => String(i.category_id) === String(c.id))
        .map((i) => ({
          name: i.name,
          description: i.description || null,
          is_active: i.is_active !== false,
        })),
    })),
  };

  const file = new URL("../src/db/default-item-catalog.json", import.meta.url);
  writeFileSync(file, JSON.stringify(catalog, null, 2) + "\n");

  const itemCount = catalog.categories.reduce((n, c) => n + c.items.length, 0);
  console.log(`Exported ${catalog.categories.length} categories and ${itemCount} items to src/db/default-item-catalog.json`);
  for (const c of catalog.categories) console.log(`  [${c.item_type}] ${c.name} (${c.items.length} items)`);
};

run()
  .catch((err) => {
    console.error("Export failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
