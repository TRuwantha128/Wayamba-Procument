import { query } from "../config/db.js";

export async function migrateJobItems() {
  // 1. job_items table — links multiple purchase_requests to one job
  await query(`
    CREATE TABLE IF NOT EXISTS job_items (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id),
      UNIQUE (job_id, purchase_request_id)
    )
  `);

  // 2. Migrate existing jobs: copy purchase_request_id -> job_items (skip nulls)
  await query(`
    INSERT INTO job_items (job_id, purchase_request_id)
    SELECT id, purchase_request_id FROM jobs
    WHERE purchase_request_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM job_items x WHERE x.job_id = jobs.id)
    ON CONFLICT DO NOTHING
  `);

  // 3. supplier_item_prices — item-wise price per supplier per job
  await query(`
    CREATE TABLE IF NOT EXISTS supplier_item_prices (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      unit_price NUMERIC(14,2),
      quantity INTEGER NOT NULL DEFAULT 1,
      total_price NUMERIC(14,2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
      UNIQUE (job_id, supplier_id, purchase_request_id)
    )
  `);

  // 4. job_winners — multiple winners support
  await query(`
    CREATE TABLE IF NOT EXISTS job_winners (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      selected_by BIGINT REFERENCES users(id),
      selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (job_id, supplier_id)
    )
  `);

  console.log("Migration complete: job_items, supplier_item_prices, job_winners");
}