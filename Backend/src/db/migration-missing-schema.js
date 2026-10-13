import { query } from "../config/db.js";

// Tables and columns the code uses that were only ever created by hand on
// the development database (or by migration scripts server.js never runs),
// so a hosted database built from the code was missing them.
// Everything is IF NOT EXISTS: an existing database is left exactly as is.
const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [`public.${name}`]);
  return !!rows[0].t;
};

export const migrateMissingSchema = async () => {
  if (await tableExists("approvals")) {
    await query(`ALTER TABLE approvals ADD COLUMN IF NOT EXISTS item_type TEXT`);
  }

  if (await tableExists("request_items")) {
    await query(`
      ALTER TABLE request_items
        ADD COLUMN IF NOT EXISTS specification_reference TEXT,
        ADD COLUMN IF NOT EXISTS drawing_reference TEXT,
        ADD COLUMN IF NOT EXISTS existing_quantity INTEGER DEFAULT 0
    `);
  }

  if (await tableExists("supplier_item_prices")) {
    await query(`
      ALTER TABLE supplier_item_prices
        ADD COLUMN IF NOT EXISTS vat_percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS vat_received BOOLEAN NOT NULL DEFAULT FALSE
    `);
  }

  if (await tableExists("jobs")) {
    // A job can bundle items from several requests, so it is created without
    // a single purchase_request_id (the items are linked through job_items).
    await query(`ALTER TABLE jobs ALTER COLUMN purchase_request_id DROP NOT NULL`);
  }

  // Item types are managed by the admin (Item Catalog -> Item Types), so the
  // old hard-coded IT / NON_IT check would reject any type added later.
  for (const table of ["purchase_requests", "request_items"]) {
    if (!(await tableExists(table))) continue;
    await query(
      `DO $$
       DECLARE c text;
       BEGIN
         FOR c IN
           SELECT conname FROM pg_constraint
            WHERE conrelid = '${table}'::regclass AND contype = 'c'
              AND pg_get_constraintdef(oid) ILIKE '%item_type%'
         LOOP
           EXECUTE format('ALTER TABLE ${table} DROP CONSTRAINT %I', c);
         END LOOP;
       END $$`
    );
  }

  if (await tableExists("purchase_orders")) {
    await query(`ALTER TABLE purchase_orders ADD COLUMN IF NOT EXISTS supplier_mobile TEXT`);
  }

  if (await tableExists("request_number_configs")) {
    // Per-requester PR series are upserted with ON CONFLICT (requester_id, item_type),
    // which needs a plain unique index (NULL requester rows never clash anyway).
    // Faculty/department uniqueness only applies to the old requester-less rows,
    // so a requester can reuse one prefix for several item types.
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS request_number_configs_requester_item_key
        ON request_number_configs (requester_id, item_type)
    `);
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS request_number_configs_legacy_key
        ON request_number_configs (faculty_code, department_code) WHERE requester_id IS NULL
    `);
    await query(`
      ALTER TABLE request_number_configs
        DROP CONSTRAINT IF EXISTS request_number_configs_faculty_code_department_code_key
    `);
  }

  await query(`
    CREATE TABLE IF NOT EXISTS item_type_approvers (
      id BIGSERIAL PRIMARY KEY,
      item_type TEXT NOT NULL,
      approver_role TEXT NOT NULL,
      description TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS messages (
      id BIGSERIAL PRIMARY KEY,
      sender_id BIGINT NOT NULL REFERENCES users(id),
      receiver_id BIGINT NOT NULL REFERENCES users(id),
      content TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
  `);

  if (await tableExists("tec_schedules")) {
    await query(`
      CREATE TABLE IF NOT EXISTS committee_reports (
        id BIGSERIAL PRIMARY KEY,
        tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
        report_data JSONB NOT NULL,
        generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_committee_reports_schedule ON committee_reports(tec_schedule_id);
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS committee_approvals (
        id BIGSERIAL PRIMARY KEY,
        committee_report_id BIGINT NOT NULL REFERENCES committee_reports(id),
        committee_type TEXT NOT NULL CHECK (committee_type IN ('MINOR', 'MAJOR')),
        decision TEXT CHECK (decision IN ('APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'RECOMMEND_AMENDMENT')),
        decision_notes TEXT,
        decided_by BIGINT REFERENCES users(id),
        decided_at TIMESTAMPTZ,
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'RECOMMEND_AMENDMENT')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_committee_approvals_report_id ON committee_approvals(committee_report_id);
      CREATE INDEX IF NOT EXISTS idx_committee_approvals_status ON committee_approvals(status);
    `);
  }

  console.log("Migration complete: missing schema");
};
