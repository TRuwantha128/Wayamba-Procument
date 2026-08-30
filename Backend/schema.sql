  -- Procurement Documentation & Notification System
  -- PostgreSQL initialization schema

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
    winner_supplier_id BIGINT REFERENCES suppliers(id),
    winner_selected_by BIGINT REFERENCES users(id),
    winner_selected_at TIMESTAMPTZ,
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

  CREATE TABLE IF NOT EXISTS purchase_requests_generated (
    id BIGSERIAL PRIMARY KEY,
    request_id BIGINT NOT NULL REFERENCES purchase_requests(id),
    purchase_order_no TEXT NOT NULL UNIQUE,
    approval_date DATE NOT NULL,
    delivery_terms TEXT NOT NULL,
    payment_terms TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'GENERATED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS quotation_documents (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    file_type TEXT,
    original_name TEXT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_purchase_requests_generated_request_id ON purchase_requests_generated(request_id);
  CREATE INDEX IF NOT EXISTS idx_purchase_requests_generated_po_no ON purchase_requests_generated(purchase_order_no);
  CREATE INDEX IF NOT EXISTS idx_quotation_documents_job_supplier ON quotation_documents(job_id, supplier_id);

  
  CREATE TABLE IF NOT EXISTS tec_board_members (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users(id),
    specialization TEXT NOT NULL,
    designation TEXT,
    department TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  
  CREATE TABLE IF NOT EXISTS tec_schedules (
    id BIGSERIAL PRIMARY KEY,
    job_id BIGINT NOT NULL REFERENCES jobs(id),
    schedule_sent_by BIGINT NOT NULL REFERENCES users(id),
    schedule_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    tec_decision_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (tec_decision_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED')),
    tec_decision_notes TEXT,
    decided_at TIMESTAMPTZ,
    decided_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (job_id)
  );
  
  CREATE TABLE IF NOT EXISTS tec_schedule_notifications (
    id BIGSERIAL PRIMARY KEY,
    tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id),
    tec_member_id BIGINT NOT NULL REFERENCES tec_board_members(id),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  
  CREATE INDEX IF NOT EXISTS idx_tec_board_members_user_id ON tec_board_members(user_id);
  CREATE INDEX IF NOT EXISTS idx_tec_board_members_is_active ON tec_board_members(is_active);
  CREATE INDEX IF NOT EXISTS idx_tec_schedules_job_id ON tec_schedules(job_id);
  CREATE INDEX IF NOT EXISTS idx_tec_schedules_status ON tec_schedules(tec_decision_status);
  CREATE INDEX IF NOT EXISTS idx_tec_schedule_notifications_member ON tec_schedule_notifications(tec_member_id);
  

    
  ALTER TABLE suppliers
    ADD COLUMN IF NOT EXISTS mobile_no    TEXT,
    ADD COLUMN IF NOT EXISTS whatsapp_no  TEXT,
    ADD COLUMN IF NOT EXISTS address      TEXT,
    ADD COLUMN IF NOT EXISTS notes        TEXT,
    ADD COLUMN IF NOT EXISTS is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW();
  
  CREATE INDEX IF NOT EXISTS idx_suppliers_category   ON suppliers(category);
  CREATE INDEX IF NOT EXISTS idx_suppliers_is_active  ON suppliers(is_active);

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

  CREATE TABLE IF NOT EXISTS purchase_orders (
    id BIGSERIAL PRIMARY KEY,
    po_number TEXT NOT NULL UNIQUE,
    job_id BIGINT NOT NULL REFERENCES jobs(id),
    supplier_id BIGINT REFERENCES suppliers(id),
    supplier_name TEXT NOT NULL,
    supplier_email TEXT,
    supplier_address TEXT,
    delivery_location TEXT NOT NULL,
    requesting_office TEXT NOT NULL,
    delivery_deadline DATE NOT NULL,
    payment_terms TEXT NOT NULL,
    notes TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_amount NUMERIC(14,2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'GENERATED'
      CHECK (status IN ('GENERATED','DELIVERY_LINK_SENT','DELIVERED','ACCEPTED')),
    generated_by BIGINT REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  
  CREATE INDEX IF NOT EXISTS idx_purchase_orders_job_id ON purchase_orders(job_id);
  CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier_id ON purchase_orders(supplier_id);
  CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status);
  
  CREATE TABLE IF NOT EXISTS delivery_confirmations (
    id BIGSERIAL PRIMARY KEY,
    po_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    job_id BIGINT NOT NULL REFERENCES jobs(id),
    token TEXT NOT NULL UNIQUE,
    token_used BOOLEAN NOT NULL DEFAULT FALSE,
    quantity_delivered INTEGER NOT NULL DEFAULT 0,
    delivery_date DATE NOT NULL DEFAULT CURRENT_DATE,
    remarks TEXT,
    acceptance_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    confirmed_by_name TEXT NOT NULL DEFAULT '',
    confirmed_by_email TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PENDING'
      CHECK (status IN ('PENDING', 'DELIVERED', 'ACCEPTED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  
  CREATE UNIQUE INDEX IF NOT EXISTS idx_delivery_confirmations_po_id
    ON delivery_confirmations(po_id);
  CREATE INDEX IF NOT EXISTS idx_delivery_confirmations_token
    ON delivery_confirmations(token);
  CREATE INDEX IF NOT EXISTS idx_delivery_confirmations_job_id
    ON delivery_confirmations(job_id);
  
  CREATE TABLE IF NOT EXISTS delivery_notes (
    id BIGSERIAL PRIMARY KEY,
    delivery_confirmation_id BIGINT NOT NULL
      REFERENCES delivery_confirmations(id) ON DELETE CASCADE,
    po_id BIGINT NOT NULL REFERENCES purchase_orders(id),
    job_id BIGINT NOT NULL REFERENCES jobs(id),
    note_number TEXT NOT NULL UNIQUE,
    supplier_name TEXT NOT NULL,
    department TEXT NOT NULL,
    item_details JSONB NOT NULL DEFAULT '[]'::jsonb,
    quantities_delivered JSONB NOT NULL DEFAULT '[]'::jsonb,
    delivery_date DATE NOT NULL,
    confirmed_by TEXT NOT NULL,
    remarks TEXT,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  
  CREATE INDEX IF NOT EXISTS idx_delivery_notes_po_id ON delivery_notes(po_id);
  CREATE INDEX IF NOT EXISTS idx_delivery_notes_job_id ON delivery_notes(job_id);
  

  CREATE TABLE IF NOT EXISTS mpp_allocation (
    id BIGSERIAL PRIMARY KEY,
    total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    updated_by BIGINT REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );