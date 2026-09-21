import { query } from "../config/db.js";

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

const dropUniqueOn = async (table, columns) => {
  const wanted = [...columns].sort();
  const { rows: cons } = await query(
    `SELECT con.conname,
            (SELECT array_agg(att.attname::text ORDER BY att.attname::text)
               FROM unnest(con.conkey) k
               JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = k) AS cols
       FROM pg_constraint con
      WHERE con.conrelid = $1::regclass AND con.contype = 'u'`,
    [table]
  );
  for (const c of cons) {
    if (JSON.stringify(c.cols) === JSON.stringify(wanted)) {
      await query(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS "${c.conname}"`);
    }
  }
  const { rows: idx } = await query(
    `SELECT ic.relname AS name,
            (SELECT array_agg(att.attname::text ORDER BY att.attname::text)
               FROM unnest(i.indkey) k
               JOIN pg_attribute att ON att.attrelid = i.indrelid AND att.attnum = k) AS cols
       FROM pg_index i
       JOIN pg_class ic ON ic.oid = i.indexrelid
      WHERE i.indrelid = $1::regclass AND i.indisunique AND NOT i.indisprimary`,
    [table]
  );
  for (const i of idx) {
    if (JSON.stringify(i.cols) === JSON.stringify(wanted)) {
      await query(`DROP INDEX IF EXISTS "${i.name}"`);
    }
  }
};

export const migrateItemLevelJobs = async () => {
  await query(`ALTER TABLE job_items ADD COLUMN IF NOT EXISTS request_item_id BIGINT REFERENCES request_items(id) ON DELETE CASCADE`);
  await dropUniqueOn("job_items", ["job_id", "purchase_request_id"]);

  await query(`
    DELETE FROM job_items ji
     WHERE ji.request_item_id IS NULL
       AND EXISTS (SELECT 1 FROM job_items x
                    WHERE x.job_id = ji.job_id
                      AND x.purchase_request_id = ji.purchase_request_id
                      AND x.request_item_id IS NOT NULL)
  `);
  await query(`
    DELETE FROM job_items a
     USING job_items b
     WHERE a.request_item_id IS NULL AND b.request_item_id IS NULL
       AND a.job_id = b.job_id AND a.purchase_request_id = b.purchase_request_id
       AND a.id > b.id
  `);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_job_items_request_item ON job_items(request_item_id)`);
  await query(`
    INSERT INTO job_items (job_id, purchase_request_id, request_item_id)
    SELECT ji.job_id, ji.purchase_request_id, ri.id
      FROM job_items ji
      JOIN request_items ri ON ri.purchase_request_id = ji.purchase_request_id
     WHERE ji.request_item_id IS NULL
    ON CONFLICT (request_item_id) DO NOTHING
  `);
  await query(`DELETE FROM job_items WHERE request_item_id IS NULL`);
  await query(`CREATE INDEX IF NOT EXISTS idx_job_items_job_request ON job_items(job_id, purchase_request_id)`);

  await query(`ALTER TABLE supplier_item_prices ADD COLUMN IF NOT EXISTS request_item_id BIGINT REFERENCES request_items(id) ON DELETE CASCADE`);
  await query(`
    UPDATE supplier_item_prices sip
       SET request_item_id = (
         SELECT MIN(ji.request_item_id) FROM job_items ji
          WHERE ji.job_id = sip.job_id AND ji.purchase_request_id = sip.purchase_request_id
       )
     WHERE sip.request_item_id IS NULL
  `);
  await dropUniqueOn("supplier_item_prices", ["job_id", "supplier_id", "purchase_request_id"]);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_sip_job_supplier_item ON supplier_item_prices(job_id, supplier_id, request_item_id)`);

  if (!(await tableExists("tec_item_decisions"))) {
    await query(`
      CREATE TABLE tec_item_decisions (
        id BIGSERIAL PRIMARY KEY,
        tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
        purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
        supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
        decision TEXT NOT NULL,
        remarks TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  }
  await query(`ALTER TABLE tec_item_decisions ADD COLUMN IF NOT EXISTS request_item_id BIGINT REFERENCES request_items(id) ON DELETE CASCADE`);
  await query(`
    UPDATE tec_item_decisions tid
       SET request_item_id = (
         SELECT MIN(ji.request_item_id)
           FROM tec_schedules ts
           JOIN job_items ji ON ji.job_id = ts.job_id AND ji.purchase_request_id = tid.purchase_request_id
          WHERE ts.id = tid.tec_schedule_id
       )
     WHERE tid.request_item_id IS NULL
  `);
  await dropUniqueOn("tec_item_decisions", ["purchase_request_id", "supplier_id", "tec_schedule_id"]);
  await query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_tec_item_decision ON tec_item_decisions(tec_schedule_id, request_item_id, supplier_id)`);

  if (await tableExists("fund_budget_commitments")) {
    await query(`ALTER TABLE fund_budget_commitments ADD COLUMN IF NOT EXISTS pending_estimate NUMERIC(18,2)`);
  }

  console.log("Migration complete: item-level jobs");
};

export default migrateItemLevelJobs;
