import { query } from "../config/db.js";

export const migrateAdmin = async () => {
  await query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS faculty TEXT,
      ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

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
  `);

  // Seed departments for existing faculties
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
};