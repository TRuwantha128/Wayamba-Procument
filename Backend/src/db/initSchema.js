import { query } from "../config/db.js";

export const initializeSchema = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS purchase_requests (
      id BIGSERIAL PRIMARY KEY,
      request_id TEXT UNIQUE,
      requester_id BIGINT NOT NULL REFERENCES users(id),
      item_name TEXT NOT NULL,
      item_description TEXT,
      technical_specifications TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK (item_type IN ('IT', 'NON_IT')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      estimated_cost NUMERIC(14,2) NOT NULL CHECK (estimated_cost >= 0),
      funding_source TEXT NOT NULL CHECK (funding_source IN ('MPP', 'SELF_FUND', 'SPECIAL_FUND')),
      justification TEXT NOT NULL,
      department TEXT NOT NULL,
      required_date DATE NOT NULL,
      attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL,
      specification_checker_id BIGINT REFERENCES users(id),
      checked_specifications TEXT,
      selected_approver_ids JSONB,
approver_selection_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS specification_reviews (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id),
      checker_id BIGINT NOT NULL REFERENCES users(id),
      reviewed_specifications TEXT NOT NULL,
      review_notes TEXT,
      decision TEXT NOT NULL CHECK (decision IN ('RETURNED_TO_REQUESTER', 'REWORK_REQUESTED')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS specification_feedback (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id),
      checker_id BIGINT NOT NULL REFERENCES users(id),
      feedback_notes TEXT,
      requested_changes JSONB NOT NULL DEFAULT '{}'::jsonb,
      feedback_status TEXT NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

  CREATE TABLE IF NOT EXISTS approvals (
  id BIGSERIAL PRIMARY KEY,
  purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id),
  approver_id BIGINT NOT NULL REFERENCES users(id),
  approver_role TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('PENDING', 'APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED')),
  comments TEXT,
  decided_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  approval_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (purchase_request_id, approver_id)
);

    CREATE TABLE IF NOT EXISTS jobs (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL UNIQUE REFERENCES purchase_requests(id),
      procurement_method TEXT NOT NULL,
      year INTEGER NOT NULL,
      serial_number INTEGER NOT NULL,
      job_number TEXT NOT NULL UNIQUE,
      supplier_category TEXT,
      assigned_clerk_id BIGINT REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'JOB_CREATED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (procurement_method, year, serial_number)
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      category TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS job_suppliers (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id),
      quotation_received BOOLEAN NOT NULL DEFAULT FALSE,
      quoted_price NUMERIC(14,2),
      submission_date DATE,
      evaluation_result TEXT,
      UNIQUE (job_id, supplier_id)
    );

    CREATE TABLE IF NOT EXISTS quotation_requests (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NOT NULL REFERENCES jobs(id),
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id),
      letter_content TEXT NOT NULL,
      submission_deadline DATE NOT NULL,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (job_id, supplier_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id),
      event_type TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS request_items (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      item_name TEXT NOT NULL,
      item_description TEXT,
      technical_specifications TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK (item_type IN ('IT', 'NON_IT')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      estimated_cost NUMERIC(14,2) NOT NULL CHECK (estimated_cost >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS request_attachments (
      id BIGSERIAL PRIMARY KEY,
      purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
      item_index INTEGER,
      file_path TEXT NOT NULL,
      stored_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_type TEXT,
      file_size BIGINT,
      uploaded_by BIGINT REFERENCES users(id),
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_request_attachments_request
      ON request_attachments(purchase_request_id);

    CREATE TABLE IF NOT EXISTS tec_board_members (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL UNIQUE REFERENCES users(id),
      specialization TEXT,
      designation TEXT,
      department TEXT,
      member_type TEXT NOT NULL DEFAULT 'TEC_BOARD' CHECK (member_type IN ('TEC_BOARD', 'MINOR_COMMITTEE', 'MAJOR_COMMITTEE')),
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    ALTER TABLE tec_board_members
      ADD COLUMN IF NOT EXISTS member_type TEXT NOT NULL DEFAULT 'TEC_BOARD'
        CHECK (member_type IN ('TEC_BOARD', 'MINOR_COMMITTEE', 'MAJOR_COMMITTEE'));
  `);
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
  await query(`
    ALTER TABLE faculties
      ADD COLUMN IF NOT EXISTS departments JSONB NOT NULL DEFAULT '[]'::jsonb;
  `);
};
