import { query } from "../config/db.js";

export const migrateAdmin = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS request_number_configs (
      id BIGSERIAL PRIMARY KEY,
      faculty_code TEXT NOT NULL,
      department_code TEXT NOT NULL,
      start_serial INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (faculty_code, department_code)
    );

    ALTER TABLE request_number_configs
      ADD COLUMN IF NOT EXISTS requester_id BIGINT REFERENCES users(id);

    ALTER TABLE request_number_configs
      ADD COLUMN IF NOT EXISTS item_type TEXT;

    DROP INDEX IF EXISTS request_number_configs_requester_unique;

    CREATE UNIQUE INDEX IF NOT EXISTS request_number_configs_requester_item_unique
      ON request_number_configs (requester_id, item_type) WHERE requester_id IS NOT NULL;
  `);

  await query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS faculty TEXT,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

    ALTER TABLE purchase_requests
      ADD COLUMN IF NOT EXISTS faculty TEXT;

    CREATE TABLE IF NOT EXISTS faculties (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      location TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS system_roles (
      id BIGSERIAL PRIMARY KEY,
      role_key TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      description TEXT,
      permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS workflow_routes (
      id BIGSERIAL PRIMARY KEY,
      requester_id BIGINT NOT NULL REFERENCES users(id),
      approver_role TEXT NOT NULL,
      approver_id BIGINT REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (requester_id, approver_role)
    );

    CREATE TABLE IF NOT EXISTS admin_reminders (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id),
      message TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id BIGSERIAL PRIMARY KEY,
      admin_id BIGINT REFERENCES users(id),
      action TEXT NOT NULL,
      target_type TEXT,
      target_id BIGINT,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS custom_workflows (
      id BIGSERIAL PRIMARY KEY,
      requester_id BIGINT NOT NULL REFERENCES users(id),
      item_type TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (requester_id, item_type)
    );

    CREATE TABLE IF NOT EXISTS custom_workflow_steps (
      id BIGSERIAL PRIMARY KEY,
      workflow_id BIGINT NOT NULL REFERENCES custom_workflows(id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      approver_id BIGINT NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (workflow_id, step_order)
    );
  `);

  // Departments as separate table
  await query(`
    CREATE TABLE IF NOT EXISTS faculty_departments (
      id BIGSERIAL PRIMARY KEY,
      faculty_id BIGINT NOT NULL REFERENCES faculties(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (faculty_id, name)
    );

    CREATE TABLE IF NOT EXISTS item_types (
      id BIGSERIAL PRIMARY KEY,
      type_key TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    INSERT INTO item_types (type_key, display_name) VALUES
      ('IT', 'IT Equipment'),
      ('NON_IT', 'Non-IT Equipment')
    ON CONFLICT (type_key) DO NOTHING;

    ALTER TABLE item_categories DROP CONSTRAINT IF EXISTS item_categories_item_type_check;
  `);

  // Seed departments for existing faculties — ONLY on first-ever run
  const seedFlag = await query(
    `SELECT 1 FROM admin_audit_log WHERE action = 'SEED_DEFAULT_DEPARTMENTS' LIMIT 1`
  );
  if (seedFlag.rows.length === 0) {
    await query(`
      INSERT INTO faculty_departments (faculty_id, name)
      SELECT f.id, d.name
      FROM faculties f
      JOIN (VALUES
        ('Faculty of Agriculture & Plantation Management', 'AGRI'),
        ('Faculty of Agriculture & Plantation Management', 'PLANT'),
        ('Faculty of Agriculture & Plantation Management', 'SOIL'),
        ('Faculty of Agriculture & Plantation Management', 'ADMIN'),
        ('Faculty of Applied Sciences', 'CMIS'),
        ('Faculty of Applied Sciences', 'IMGT'),
        ('Faculty of Applied Sciences', 'MATHS'),
        ('Faculty of Applied Sciences', 'STATS'),
        ('Faculty of Applied Sciences', 'ADMIN'),
        ('Faculty of Business Studies & Finance', 'ACCT'),
        ('Faculty of Business Studies & Finance', 'FIN'),
        ('Faculty of Business Studies & Finance', 'MGMT'),
        ('Faculty of Business Studies & Finance', 'MKTG'),
        ('Faculty of Business Studies & Finance', 'ADMIN'),
        ('Faculty of Livestock, Fisheries & Nutrition', 'LIVE'),
        ('Faculty of Livestock, Fisheries & Nutrition', 'FISH'),
        ('Faculty of Livestock, Fisheries & Nutrition', 'NUTR'),
        ('Faculty of Livestock, Fisheries & Nutrition', 'ADMIN'),
        ('Faculty of Technology', 'CIVIL'),
        ('Faculty of Technology', 'ELEC'),
        ('Faculty of Technology', 'MECH'),
        ('Faculty of Technology', 'ICT'),
        ('Faculty of Technology', 'ADMIN'),
        ('Faculty of Medicine', 'MBBS'),
        ('Faculty of Medicine', 'NURSING'),
        ('Faculty of Medicine', 'PHARM'),
        ('Faculty of Medicine', 'ADMIN')
      ) AS d(faculty_name, name) ON f.name ILIKE '%' || d.faculty_name || '%'
      OR d.faculty_name ILIKE '%' || f.name || '%'
      ON CONFLICT (faculty_id, name) DO NOTHING;
    `);
    await query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, details)
       VALUES (NULL, 'SEED_DEFAULT_DEPARTMENTS', 'system', '{}'::jsonb)`
    );
  }

  // locations + the extra role columns were only ever created by hand, so a
  // fresh database had none of them. IF NOT EXISTS keeps existing DBs as-is.
  await query(`
    CREATE TABLE IF NOT EXISTS locations (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    ALTER TABLE system_roles
      ADD COLUMN IF NOT EXISTS location_id BIGINT REFERENCES locations(id);
  `);

  await query(`
    ALTER TABLE system_roles
      ADD COLUMN IF NOT EXISTS work_queue_type TEXT,
      ADD COLUMN IF NOT EXISTS faculty_id BIGINT,
      ADD COLUMN IF NOT EXISTS department_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
  `);

  await query(`ALTER TABLE system_roles ADD COLUMN IF NOT EXISTS requires_faculty BOOLEAN`);
  await query(`
    UPDATE system_roles
       SET requires_faculty = (role_key IN ('REQUESTING_OFFICER', 'DEAN', 'MAINTENANCE_ENGINEER', 'SPECIFICATION_CHECKER'))
     WHERE requires_faculty IS NULL
  `);
  await query(`ALTER TABLE system_roles ALTER COLUMN requires_faculty SET DEFAULT FALSE`);

  // Trash bin for roles: deleteRole no longer erases the row — it stamps
  // deleted_at instead, so a mistaken delete can be restored. Only the
  // permanent-delete action (from inside the trash) removes the row.
  await query(`ALTER TABLE system_roles ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`);
};