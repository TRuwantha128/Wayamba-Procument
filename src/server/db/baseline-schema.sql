--
-- PostgreSQL database dump
--

\restrict iWz7M8NLGdv5BAFfdBcpmNTKHKUMIrHQxQI5rUVPINX273RhMYVIEIR2UMtTiUW

-- Dumped from database version 17.9
-- Dumped by pg_dump version 17.9

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: admin_audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_audit_log (
    id bigint NOT NULL,
    admin_id bigint,
    action character varying(255) NOT NULL,
    target_type character varying(100),
    target_id bigint,
    details jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_audit_log_id_seq OWNED BY public.admin_audit_log.id;


--
-- Name: admin_reminders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_reminders (
    id bigint NOT NULL,
    user_id bigint,
    message text DEFAULT 'Please approve my account'::text,
    is_read boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now()
);


--
-- Name: admin_reminders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_reminders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_reminders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_reminders_id_seq OWNED BY public.admin_reminders.id;


--
-- Name: approvals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.approvals (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    approver_id bigint NOT NULL,
    approver_role text NOT NULL,
    decision text NOT NULL,
    comments text,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    approval_order integer DEFAULT 0,
    is_active boolean DEFAULT false,
    item_type text,
    CONSTRAINT approvals_decision_check CHECK ((decision = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text, 'CLARIFICATION_REQUESTED'::text])))
);


--
-- Name: approvals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.approvals_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: approvals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.approvals_id_seq OWNED BY public.approvals.id;


--
-- Name: backup_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_requests (
    id bigint NOT NULL,
    requested_by bigint,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    picked_at timestamp with time zone,
    finished_at timestamp with time zone,
    message text,
    CONSTRAINT backup_requests_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'RUNNING'::text, 'DONE'::text, 'FAILED'::text, 'CANCELLED'::text])))
);


--
-- Name: backup_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.backup_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: backup_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.backup_requests_id_seq OWNED BY public.backup_requests.id;


--
-- Name: backup_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_runs (
    id bigint NOT NULL,
    kind text NOT NULL,
    status text NOT NULL,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    size_bytes bigint,
    location text,
    details text,
    host text,
    CONSTRAINT backup_runs_status_check CHECK ((status = ANY (ARRAY['RUNNING'::text, 'SUCCESS'::text, 'FAILED'::text])))
);


--
-- Name: backup_runs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.backup_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: backup_runs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.backup_runs_id_seq OWNED BY public.backup_runs.id;


--
-- Name: backup_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.backup_settings (
    id smallint DEFAULT 1 NOT NULL,
    daily_enabled boolean DEFAULT true NOT NULL,
    daily_time time without time zone DEFAULT '01:30:00'::time without time zone NOT NULL,
    restore_test_enabled boolean DEFAULT true NOT NULL,
    restore_test_day smallint DEFAULT 0 NOT NULL,
    restore_test_time time without time zone DEFAULT '04:00:00'::time without time zone NOT NULL,
    timezone text DEFAULT 'Asia/Colombo'::text NOT NULL,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT backup_settings_id_check CHECK ((id = 1)),
    CONSTRAINT backup_settings_restore_test_day_check CHECK (((restore_test_day >= 0) AND (restore_test_day <= 6)))
);


--
-- Name: backup_schedule_state; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.backup_schedule_state AS
 WITH s AS (
         SELECT backup_settings.id,
            backup_settings.daily_enabled,
            backup_settings.daily_time,
            backup_settings.restore_test_enabled,
            backup_settings.restore_test_day,
            backup_settings.restore_test_time,
            backup_settings.timezone,
            backup_settings.updated_by,
            backup_settings.updated_at,
            (now() AT TIME ZONE backup_settings.timezone) AS local_now
           FROM public.backup_settings
          WHERE (backup_settings.id = 1)
        ), slots AS (
         SELECT s.id,
            s.daily_enabled,
            s.daily_time,
            s.restore_test_enabled,
            s.restore_test_day,
            s.restore_test_time,
            s.timezone,
            s.updated_by,
            s.updated_at,
            s.local_now,
                CASE
                    WHEN ((date_trunc('day'::text, s.local_now) + (s.daily_time)::interval) <= s.local_now) THEN (date_trunc('day'::text, s.local_now) + (s.daily_time)::interval)
                    ELSE ((date_trunc('day'::text, s.local_now) - '1 day'::interval) + (s.daily_time)::interval)
                END AS daily_last_local,
            ((date_trunc('day'::text, s.local_now) - make_interval(days => ((((EXTRACT(dow FROM s.local_now))::integer - s.restore_test_day) + 7) % 7))) + (s.restore_test_time)::interval) AS test_candidate_local
           FROM s
        ), t AS (
         SELECT slots.id,
            slots.daily_enabled,
            slots.daily_time,
            slots.restore_test_enabled,
            slots.restore_test_day,
            slots.restore_test_time,
            slots.timezone,
            slots.updated_by,
            slots.updated_at,
            slots.local_now,
            slots.daily_last_local,
            slots.test_candidate_local,
                CASE
                    WHEN (slots.test_candidate_local <= slots.local_now) THEN slots.test_candidate_local
                    ELSE (slots.test_candidate_local - '7 days'::interval)
                END AS test_last_local
           FROM slots
        )
 SELECT daily_enabled,
    daily_time,
    restore_test_enabled,
    restore_test_day,
    restore_test_time,
    timezone,
    updated_at,
    updated_by,
    (daily_last_local AT TIME ZONE timezone) AS daily_last_slot,
    ((daily_last_local + '1 day'::interval) AT TIME ZONE timezone) AS daily_next_slot,
    (test_last_local AT TIME ZONE timezone) AS test_last_slot,
    ((test_last_local + '7 days'::interval) AT TIME ZONE timezone) AS test_next_slot,
    (daily_enabled AND ((daily_last_local AT TIME ZONE timezone) > updated_at) AND (NOT (EXISTS ( SELECT 1
           FROM public.backup_runs r
          WHERE ((r.kind = 'DB_DUMP'::text) AND (r.started_at >= (t.daily_last_local AT TIME ZONE t.timezone))))))) AS daily_due,
    (restore_test_enabled AND ((test_last_local AT TIME ZONE timezone) > updated_at) AND (NOT (EXISTS ( SELECT 1
           FROM public.backup_runs r
          WHERE ((r.kind = 'RESTORE_TEST'::text) AND (r.started_at >= (t.test_last_local AT TIME ZONE t.timezone))))))) AS test_due
   FROM t;


--
-- Name: category_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.category_items (
    id bigint NOT NULL,
    category_id bigint NOT NULL,
    name text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: category_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.category_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: category_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.category_items_id_seq OWNED BY public.category_items.id;


--
-- Name: committee_approvals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committee_approvals (
    id bigint NOT NULL,
    committee_report_id bigint NOT NULL,
    committee_type text NOT NULL,
    decision text,
    decision_notes text,
    decided_by bigint,
    decided_at timestamp with time zone,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    finalized_at timestamp with time zone,
    CONSTRAINT committee_approvals_committee_type_check CHECK ((committee_type = ANY (ARRAY['MINOR'::text, 'MAJOR'::text]))),
    CONSTRAINT committee_approvals_decision_check CHECK ((decision = ANY (ARRAY['APPROVED'::text, 'REJECTED'::text, 'CLARIFICATION_REQUESTED'::text, 'RECOMMEND_AMENDMENT'::text]))),
    CONSTRAINT committee_approvals_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text, 'CLARIFICATION_REQUESTED'::text, 'RECOMMEND_AMENDMENT'::text])))
);


--
-- Name: committee_approvals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committee_approvals_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committee_approvals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committee_approvals_id_seq OWNED BY public.committee_approvals.id;


--
-- Name: committee_member_decisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committee_member_decisions (
    id bigint NOT NULL,
    committee_approval_id bigint NOT NULL,
    user_id bigint NOT NULL,
    decision text NOT NULL,
    notes text,
    decided_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT committee_member_decisions_decision_check CHECK ((decision = ANY (ARRAY['APPROVED'::text, 'REJECTED'::text, 'CLARIFICATION_REQUESTED'::text, 'RECOMMEND_AMENDMENT'::text])))
);


--
-- Name: committee_member_decisions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committee_member_decisions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committee_member_decisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committee_member_decisions_id_seq OWNED BY public.committee_member_decisions.id;


--
-- Name: committee_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.committee_reports (
    id integer NOT NULL,
    tec_schedule_id integer NOT NULL,
    report_data jsonb NOT NULL,
    generated_at timestamp without time zone DEFAULT now()
);


--
-- Name: committee_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.committee_reports_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: committee_reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.committee_reports_id_seq OWNED BY public.committee_reports.id;


--
-- Name: custom_workflow_steps; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.custom_workflow_steps (
    id bigint NOT NULL,
    workflow_id bigint NOT NULL,
    step_order integer NOT NULL,
    approver_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    step_type text DEFAULT 'APPROVAL'::text NOT NULL,
    step_label text
);


--
-- Name: custom_workflow_steps_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.custom_workflow_steps_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: custom_workflow_steps_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.custom_workflow_steps_id_seq OWNED BY public.custom_workflow_steps.id;


--
-- Name: custom_workflows; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.custom_workflows (
    id bigint NOT NULL,
    requester_id bigint NOT NULL,
    item_type text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    procurement_method text,
    min_cost numeric(14,2),
    max_cost numeric(14,2),
    terminal_stage text DEFAULT 'SUPPLY_BRANCH'::text NOT NULL,
    priority integer DEFAULT 0 NOT NULL
);


--
-- Name: custom_workflows_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.custom_workflows_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: custom_workflows_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.custom_workflows_id_seq OWNED BY public.custom_workflows.id;


--
-- Name: delivery_confirmations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.delivery_confirmations (
    id bigint NOT NULL,
    po_id bigint NOT NULL,
    job_id bigint NOT NULL,
    token text NOT NULL,
    token_used boolean DEFAULT false NOT NULL,
    quantity_delivered integer DEFAULT 0 NOT NULL,
    delivery_date date DEFAULT CURRENT_DATE NOT NULL,
    remarks text,
    acceptance_confirmed boolean DEFAULT false NOT NULL,
    confirmed_by_name text DEFAULT ''::text NOT NULL,
    confirmed_by_email text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT delivery_confirmations_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'DELIVERED'::text, 'ACCEPTED'::text])))
);


--
-- Name: delivery_confirmations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.delivery_confirmations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: delivery_confirmations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.delivery_confirmations_id_seq OWNED BY public.delivery_confirmations.id;


--
-- Name: delivery_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.delivery_lines (
    id bigint NOT NULL,
    po_id bigint NOT NULL,
    job_id bigint NOT NULL,
    requester_id bigint NOT NULL,
    token text NOT NULL,
    status text DEFAULT 'PENDING'::text NOT NULL,
    sent_count integer DEFAULT 0 NOT NULL,
    last_sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT delivery_lines_status_check CHECK ((status = ANY (ARRAY['PENDING'::text, 'PARTIAL'::text, 'COMPLETE'::text, 'CLOSED'::text])))
);


--
-- Name: delivery_lines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.delivery_lines_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: delivery_lines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.delivery_lines_id_seq OWNED BY public.delivery_lines.id;


--
-- Name: delivery_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.delivery_notes (
    id bigint NOT NULL,
    delivery_confirmation_id bigint NOT NULL,
    po_id bigint NOT NULL,
    job_id bigint NOT NULL,
    note_number text NOT NULL,
    supplier_name text NOT NULL,
    department text NOT NULL,
    item_details jsonb DEFAULT '[]'::jsonb NOT NULL,
    quantities_delivered jsonb DEFAULT '[]'::jsonb NOT NULL,
    delivery_date date NOT NULL,
    confirmed_by text NOT NULL,
    remarks text,
    generated_at timestamp with time zone DEFAULT now() NOT NULL,
    requesting_office text
);


--
-- Name: delivery_notes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.delivery_notes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: delivery_notes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.delivery_notes_id_seq OWNED BY public.delivery_notes.id;


--
-- Name: delivery_receipts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.delivery_receipts (
    id bigint NOT NULL,
    line_id bigint NOT NULL,
    po_id bigint NOT NULL,
    job_id bigint NOT NULL,
    requester_id bigint NOT NULL,
    delivery_note_id bigint,
    voucher_id bigint,
    receipt_date date NOT NULL,
    received_by_name text NOT NULL,
    supplier_reference text,
    remarks text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: delivery_receipts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.delivery_receipts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: delivery_receipts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.delivery_receipts_id_seq OWNED BY public.delivery_receipts.id;


--
-- Name: faculties; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculties (
    id bigint NOT NULL,
    name character varying(255) NOT NULL,
    location character varying(255),
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    departments jsonb DEFAULT '[]'::jsonb NOT NULL
);


--
-- Name: faculties_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faculties_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faculties_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faculties_id_seq OWNED BY public.faculties.id;


--
-- Name: faculty_departments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculty_departments (
    id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: faculty_departments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faculty_departments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faculty_departments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faculty_departments_id_seq OWNED BY public.faculty_departments.id;


--
-- Name: fund_budget_commitments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_budget_commitments (
    id bigint NOT NULL,
    budget_id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    estimated_amount numeric(18,2) DEFAULT 0 NOT NULL,
    actual_amount numeric(18,2),
    over_budget_ack boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    spent_at timestamp with time zone,
    pending_estimate numeric(18,2)
);


--
-- Name: fund_budget_commitments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fund_budget_commitments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fund_budget_commitments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fund_budget_commitments_id_seq OWNED BY public.fund_budget_commitments.id;


--
-- Name: fund_budget_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_budget_members (
    budget_id bigint NOT NULL,
    user_id bigint NOT NULL,
    added_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fund_budget_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_budget_settings (
    setting_key text NOT NULL,
    setting_value text,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fund_budget_years; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_budget_years (
    id bigint NOT NULL,
    label text NOT NULL,
    starts_on date NOT NULL,
    ends_on date,
    status text DEFAULT 'active'::text NOT NULL,
    closed_at timestamp with time zone,
    closed_by bigint,
    close_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fund_budget_years_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fund_budget_years_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fund_budget_years_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fund_budget_years_id_seq OWNED BY public.fund_budget_years.id;


--
-- Name: fund_budgets; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fund_budgets (
    id bigint NOT NULL,
    year_id bigint NOT NULL,
    funding_source text NOT NULL,
    holder_user_id bigint NOT NULL,
    parent_budget_id bigint,
    amount numeric(18,2) DEFAULT 0 NOT NULL,
    note text,
    created_by bigint,
    updated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fund_budgets_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fund_budgets_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fund_budgets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fund_budgets_id_seq OWNED BY public.fund_budgets.id;


--
-- Name: item_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.item_categories (
    id bigint NOT NULL,
    name text NOT NULL,
    item_type text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: item_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.item_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: item_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.item_categories_id_seq OWNED BY public.item_categories.id;


--
-- Name: item_type_approvers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.item_type_approvers (
    id bigint NOT NULL,
    item_type text NOT NULL,
    approver_role text NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: item_type_approvers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.item_type_approvers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: item_type_approvers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.item_type_approvers_id_seq OWNED BY public.item_type_approvers.id;


--
-- Name: item_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.item_types (
    id bigint NOT NULL,
    type_key text NOT NULL,
    display_name text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: item_types_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.item_types_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: item_types_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.item_types_id_seq OWNED BY public.item_types.id;


--
-- Name: job_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_items (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    request_item_id bigint
);


--
-- Name: job_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.job_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: job_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.job_items_id_seq OWNED BY public.job_items.id;


--
-- Name: job_suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_suppliers (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    quotation_received boolean DEFAULT false NOT NULL,
    quoted_price numeric(14,2),
    submission_date date,
    evaluation_result text
);


--
-- Name: job_suppliers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.job_suppliers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: job_suppliers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.job_suppliers_id_seq OWNED BY public.job_suppliers.id;


--
-- Name: job_winners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.job_winners (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    selected_by bigint,
    selected_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: job_winners_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.job_winners_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: job_winners_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.job_winners_id_seq OWNED BY public.job_winners.id;


--
-- Name: jobs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.jobs (
    id bigint NOT NULL,
    purchase_request_id bigint,
    procurement_method text NOT NULL,
    year integer NOT NULL,
    serial_number integer NOT NULL,
    job_number text NOT NULL,
    supplier_category text,
    assigned_clerk_id bigint,
    status text DEFAULT 'JOB_CREATED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    winner_supplier_id bigint,
    winner_selected_by bigint,
    winner_selected_at timestamp with time zone
);


--
-- Name: jobs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: jobs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.jobs_id_seq OWNED BY public.jobs.id;


--
-- Name: locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.locations (
    id bigint NOT NULL,
    name text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: locations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.locations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: locations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.locations_id_seq OWNED BY public.locations.id;


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id bigint NOT NULL,
    sender_id bigint NOT NULL,
    receiver_id bigint NOT NULL,
    content text NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.messages_id_seq OWNED BY public.messages.id;


--
-- Name: mpp_allocation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mpp_allocation (
    id bigint NOT NULL,
    total_amount numeric(14,2) DEFAULT 0 NOT NULL,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: mpp_allocation_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mpp_allocation_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mpp_allocation_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.mpp_allocation_id_seq OWNED BY public.mpp_allocation.id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    event_type text NOT NULL,
    subject text NOT NULL,
    message text NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    entity_type text,
    entity_id bigint,
    link text,
    read_at timestamp with time zone,
    refs_backfilled boolean DEFAULT false NOT NULL
);


--
-- Name: notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_id_seq OWNED BY public.notifications.id;


--
-- Name: password_reset_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_requests (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    note text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    resolved_by bigint
);


--
-- Name: password_reset_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.password_reset_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: password_reset_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.password_reset_requests_id_seq OWNED BY public.password_reset_requests.id;


--
-- Name: payment_vouchers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_vouchers (
    id bigint NOT NULL,
    voucher_number text NOT NULL,
    job_id bigint NOT NULL,
    po_id bigint NOT NULL,
    delivery_note_id bigint NOT NULL,
    supplier_name text NOT NULL,
    supplier_code text,
    invoice_reference text,
    delivery_note_reference text NOT NULL,
    po_number text NOT NULL,
    job_number text NOT NULL,
    payable_amount numeric(14,2) NOT NULL,
    department text NOT NULL,
    voucher_date date DEFAULT CURRENT_DATE NOT NULL,
    status text DEFAULT 'GENERATED'::text NOT NULL,
    generated_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    line_items jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_partial boolean DEFAULT false NOT NULL,
    raised_by_user bigint,
    voucher_type text,
    voucher_no text,
    financial_year integer,
    object_code text,
    invoice_no text,
    inventory_no text,
    ledger_folio text,
    description text,
    order_no text,
    approval_label text,
    authority_ref text,
    payee_address text,
    amount_without_vat numeric(14,2),
    vat_percentage numeric(5,2),
    vat_amount numeric(14,2),
    stamp_fee numeric(14,2),
    net_payable numeric(14,2),
    amount_words text,
    annexures jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT payment_vouchers_status_check CHECK ((status = ANY (ARRAY['GENERATED'::text, 'PROCESSED'::text])))
);


--
-- Name: payment_vouchers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.payment_vouchers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: payment_vouchers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.payment_vouchers_id_seq OWNED BY public.payment_vouchers.id;


--
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_orders (
    id bigint NOT NULL,
    po_number text NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    supplier_name text NOT NULL,
    supplier_email text,
    supplier_address text,
    delivery_location text NOT NULL,
    requesting_office text NOT NULL,
    delivery_deadline date NOT NULL,
    payment_terms text NOT NULL,
    notes text,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    total_amount numeric(14,2) DEFAULT 0 NOT NULL,
    status text DEFAULT 'GENERATED'::text NOT NULL,
    generated_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    supplier_mobile text,
    university_campus text,
    requesting_office_title text,
    contact_phone text,
    supply_days integer,
    vat_percentage numeric(5,2),
    short_closed boolean DEFAULT false NOT NULL,
    short_close_reason text,
    closed_at timestamp with time zone,
    closed_by bigint,
    CONSTRAINT purchase_orders_status_check CHECK ((status = ANY (ARRAY['GENERATED'::text, 'DELIVERY_LINK_SENT'::text, 'DELIVERED'::text, 'ACCEPTED'::text, 'PAYMENT_VOUCHER_GENERATED'::text])))
);


--
-- Name: purchase_orders_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.purchase_orders_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: purchase_orders_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.purchase_orders_id_seq OWNED BY public.purchase_orders.id;


--
-- Name: purchase_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_requests (
    id bigint NOT NULL,
    request_id text,
    requester_id bigint NOT NULL,
    item_name text NOT NULL,
    item_description text,
    technical_specifications text NOT NULL,
    item_type text NOT NULL,
    quantity integer NOT NULL,
    estimated_cost numeric(14,2) NOT NULL,
    funding_source text NOT NULL,
    justification text NOT NULL,
    department text,
    required_date date NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    status text NOT NULL,
    specification_checker_id bigint,
    checked_specifications text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    faculty text,
    approval_chain jsonb DEFAULT '[]'::jsonb,
    current_approver_id bigint,
    submitted_by_role text,
    selected_approver_ids jsonb DEFAULT '[]'::jsonb,
    approver_selection_notes text,
    it_approval_status text,
    non_it_approval_status text,
    procurement_method text,
    urgency_justification text,
    CONSTRAINT purchase_requests_estimated_cost_check CHECK ((estimated_cost >= (0)::numeric)),
    CONSTRAINT purchase_requests_funding_source_check CHECK ((funding_source = ANY (ARRAY['MPP'::text, 'SELF_FUND'::text, 'SPECIAL_FUND'::text]))),
    CONSTRAINT purchase_requests_quantity_check CHECK ((quantity > 0))
);


--
-- Name: purchase_requests_generated; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_requests_generated (
    id bigint NOT NULL,
    request_id bigint NOT NULL,
    purchase_order_no text NOT NULL,
    approval_date date NOT NULL,
    delivery_terms text NOT NULL,
    payment_terms text NOT NULL,
    notes text,
    status text DEFAULT 'GENERATED'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: purchase_requests_generated_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.purchase_requests_generated_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: purchase_requests_generated_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.purchase_requests_generated_id_seq OWNED BY public.purchase_requests_generated.id;


--
-- Name: purchase_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.purchase_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: purchase_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.purchase_requests_id_seq OWNED BY public.purchase_requests.id;


--
-- Name: quotation_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quotation_documents (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    file_path text NOT NULL,
    file_type text,
    original_name text,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: quotation_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.quotation_documents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: quotation_documents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.quotation_documents_id_seq OWNED BY public.quotation_documents.id;


--
-- Name: quotation_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quotation_requests (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    letter_content text NOT NULL,
    submission_deadline date NOT NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: quotation_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.quotation_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: quotation_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.quotation_requests_id_seq OWNED BY public.quotation_requests.id;


--
-- Name: repeat_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.repeat_orders (
    job_id bigint NOT NULL,
    status text DEFAULT 'PENDING_APPROVAL'::text NOT NULL,
    reason text NOT NULL,
    report_data jsonb NOT NULL,
    window_months integer NOT NULL,
    requested_by bigint,
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_by bigint,
    approved_at timestamp with time zone,
    decision_notes text
);


--
-- Name: request_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.request_attachments (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    item_index integer,
    file_path text NOT NULL,
    stored_name text NOT NULL,
    original_name text NOT NULL,
    file_type text,
    file_size bigint,
    uploaded_by bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    deleted_by bigint
);


--
-- Name: request_attachments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.request_attachments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: request_attachments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.request_attachments_id_seq OWNED BY public.request_attachments.id;


--
-- Name: request_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.request_items (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    item_name text NOT NULL,
    item_description text,
    technical_specifications text NOT NULL,
    item_type text NOT NULL,
    quantity integer NOT NULL,
    estimated_cost numeric(14,2) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    specification_reference text,
    drawing_reference text,
    existing_quantity integer DEFAULT 0 NOT NULL,
    CONSTRAINT request_items_estimated_cost_check CHECK ((estimated_cost >= (0)::numeric)),
    CONSTRAINT request_items_quantity_check CHECK ((quantity > 0))
);


--
-- Name: request_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.request_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: request_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.request_items_id_seq OWNED BY public.request_items.id;


--
-- Name: request_number_configs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.request_number_configs (
    id bigint NOT NULL,
    faculty_code text NOT NULL,
    department_code text NOT NULL,
    start_serial integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    requester_id bigint,
    item_type text
);


--
-- Name: request_number_configs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.request_number_configs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: request_number_configs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.request_number_configs_id_seq OWNED BY public.request_number_configs.id;


--
-- Name: specialization_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.specialization_groups (
    id bigint NOT NULL,
    group_key text NOT NULL,
    label text NOT NULL,
    tone text DEFAULT 'blue'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: specialization_groups_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.specialization_groups_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: specialization_groups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.specialization_groups_id_seq OWNED BY public.specialization_groups.id;


--
-- Name: specializations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.specializations (
    id bigint NOT NULL,
    name text NOT NULL,
    group_key text DEFAULT 'other'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: specializations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.specializations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: specializations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.specializations_id_seq OWNED BY public.specializations.id;


--
-- Name: specification_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.specification_feedback (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    checker_id bigint NOT NULL,
    feedback_notes text,
    requested_changes jsonb DEFAULT '{}'::jsonb NOT NULL,
    feedback_status text DEFAULT 'PENDING'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: specification_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.specification_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: specification_feedback_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.specification_feedback_id_seq OWNED BY public.specification_feedback.id;


--
-- Name: specification_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.specification_reviews (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    checker_id bigint NOT NULL,
    reviewed_specifications text NOT NULL,
    review_notes text,
    decision text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT specification_reviews_decision_check CHECK ((decision = ANY (ARRAY['RETURNED_TO_REQUESTER'::text, 'REWORK_REQUESTED'::text])))
);


--
-- Name: specification_reviews_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.specification_reviews_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: specification_reviews_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.specification_reviews_id_seq OWNED BY public.specification_reviews.id;


--
-- Name: supplier_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplier_categories (
    id bigint NOT NULL,
    name text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: supplier_categories_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.supplier_categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: supplier_categories_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.supplier_categories_id_seq OWNED BY public.supplier_categories.id;


--
-- Name: supplier_item_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplier_item_prices (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    unit_price numeric(14,2),
    quantity integer DEFAULT 1 NOT NULL,
    total_price numeric(14,2) GENERATED ALWAYS AS ((unit_price * (quantity)::numeric)) STORED,
    vat_percentage numeric(5,2) DEFAULT 0 NOT NULL,
    vat_received boolean DEFAULT false NOT NULL,
    request_item_id bigint,
    brand text,
    model text,
    country_of_origin text
);


--
-- Name: supplier_item_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.supplier_item_prices_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: supplier_item_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.supplier_item_prices_id_seq OWNED BY public.supplier_item_prices.id;


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppliers (
    id bigint NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    category text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    mobile_no text,
    whatsapp_no text,
    address text,
    notes text,
    is_active boolean DEFAULT true NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: suppliers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.suppliers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: suppliers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.suppliers_id_seq OWNED BY public.suppliers.id;


--
-- Name: system_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_roles (
    id bigint NOT NULL,
    role_key character varying(100) NOT NULL,
    display_name character varying(255) NOT NULL,
    description text,
    permissions jsonb DEFAULT '[]'::jsonb,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    location_id bigint,
    work_queue_type text,
    faculty_id bigint,
    department_ids jsonb DEFAULT '[]'::jsonb,
    requires_faculty boolean DEFAULT false,
    deleted_at timestamp with time zone
);


--
-- Name: system_roles_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_roles_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_roles_id_seq OWNED BY public.system_roles.id;


--
-- Name: system_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_settings (
    setting_key text NOT NULL,
    setting_value text NOT NULL,
    description text,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tec_board_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_board_members (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    specialization text NOT NULL,
    designation text,
    department text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    member_type text DEFAULT 'TEC_BOARD'::text NOT NULL,
    deleted_at timestamp with time zone,
    CONSTRAINT tec_board_members_member_type_check CHECK ((member_type = ANY (ARRAY['TEC_BOARD'::text, 'MINOR_COMMITTEE'::text, 'MAJOR_COMMITTEE'::text])))
);


--
-- Name: tec_board_members_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_board_members_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_board_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_board_members_id_seq OWNED BY public.tec_board_members.id;


--
-- Name: tec_item_decisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_item_decisions (
    id bigint NOT NULL,
    tec_schedule_id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    decision text NOT NULL,
    remarks text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    request_item_id bigint,
    CONSTRAINT tec_item_decisions_decision_check CHECK ((decision = ANY (ARRAY['RECOMMENDED'::text, 'REJECTED'::text, 'RECALL'::text, 'CALL_SAMPLE'::text, 'NOT_QUOTED'::text])))
);


--
-- Name: tec_item_decisions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_item_decisions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_item_decisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_item_decisions_id_seq OWNED BY public.tec_item_decisions.id;


--
-- Name: tec_member_item_decisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_member_item_decisions (
    id bigint NOT NULL,
    tec_schedule_id bigint NOT NULL,
    tec_member_id bigint NOT NULL,
    round integer DEFAULT 1 NOT NULL,
    request_item_id bigint NOT NULL,
    supplier_id bigint NOT NULL,
    decision text NOT NULL,
    remarks text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tec_member_item_decisions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_member_item_decisions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_member_item_decisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_member_item_decisions_id_seq OWNED BY public.tec_member_item_decisions.id;


--
-- Name: tec_schedule_decisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_schedule_decisions (
    id integer NOT NULL,
    tec_schedule_id integer NOT NULL,
    tec_member_id integer NOT NULL,
    decision character varying(50) NOT NULL,
    notes text,
    decided_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: tec_schedule_decisions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_schedule_decisions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_schedule_decisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_schedule_decisions_id_seq OWNED BY public.tec_schedule_decisions.id;


--
-- Name: tec_schedule_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_schedule_members (
    id bigint NOT NULL,
    tec_schedule_id bigint NOT NULL,
    tec_member_id bigint NOT NULL,
    round integer DEFAULT 1 NOT NULL,
    state text DEFAULT 'NOT_STARTED'::text NOT NULL,
    remarks text,
    submitted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT tec_schedule_members_state_check CHECK ((state = ANY (ARRAY['NOT_STARTED'::text, 'DRAFT'::text, 'SUBMITTED'::text])))
);


--
-- Name: tec_schedule_members_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_schedule_members_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_schedule_members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_schedule_members_id_seq OWNED BY public.tec_schedule_members.id;


--
-- Name: tec_schedule_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_schedule_notifications (
    id bigint NOT NULL,
    tec_schedule_id bigint NOT NULL,
    tec_member_id bigint NOT NULL,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: tec_schedule_notifications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_schedule_notifications_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_schedule_notifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_schedule_notifications_id_seq OWNED BY public.tec_schedule_notifications.id;


--
-- Name: tec_schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tec_schedules (
    id bigint NOT NULL,
    job_id bigint NOT NULL,
    schedule_sent_by bigint NOT NULL,
    schedule_sent_at timestamp with time zone DEFAULT now() NOT NULL,
    tec_decision_status text DEFAULT 'PENDING'::text NOT NULL,
    tec_decision_notes text,
    decided_at timestamp with time zone,
    decided_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    round integer DEFAULT 1 NOT NULL,
    outcome jsonb,
    CONSTRAINT tec_schedules_decision_status_check CHECK ((tec_decision_status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text, 'CLARIFICATION_REQUESTED'::text, 'RETURNED'::text])))
);


--
-- Name: tec_schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.tec_schedules_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: tec_schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.tec_schedules_id_seq OWNED BY public.tec_schedules.id;


--
-- Name: urgent_procurement_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.urgent_procurement_files (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    kind text NOT NULL,
    file_path text NOT NULL,
    stored_name text NOT NULL,
    original_name text NOT NULL,
    file_type text,
    file_size bigint,
    uploaded_by bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    deleted_by bigint,
    CONSTRAINT urgent_procurement_files_kind_check CHECK ((kind = ANY (ARRAY['QUOTATION'::text, 'DELIVERY'::text, 'PO'::text])))
);


--
-- Name: urgent_procurement_files_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.urgent_procurement_files_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: urgent_procurement_files_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.urgent_procurement_files_id_seq OWNED BY public.urgent_procurement_files.id;


--
-- Name: urgent_procurement_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.urgent_procurement_items (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    request_item_id bigint NOT NULL,
    unit_price numeric(14,2),
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: urgent_procurement_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.urgent_procurement_items_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: urgent_procurement_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.urgent_procurement_items_id_seq OWNED BY public.urgent_procurement_items.id;


--
-- Name: urgent_procurements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.urgent_procurements (
    id bigint NOT NULL,
    purchase_request_id bigint NOT NULL,
    supplier_name text,
    supplier_phone text,
    supplier_email text,
    supplier_address text,
    quotation_ref text,
    quotation_date date,
    quotation_amount numeric(14,2),
    quotation_recorded_at timestamp with time zone,
    delivered_on date,
    delivery_note_ref text,
    delivery_remarks text,
    delivery_recorded_at timestamp with time zone,
    submitted_at timestamp with time zone,
    submitted_by bigint,
    return_reason text,
    returned_at timestamp with time zone,
    returned_by bigint,
    po_number text,
    po_date date,
    po_amount numeric(14,2),
    po_notes text,
    po_generated_at timestamp with time zone,
    po_generated_by bigint,
    completed_at timestamp with time zone,
    completed_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    receipt_confirmed_at timestamp with time zone,
    receipt_confirmed_by bigint,
    assigned_clerk_id bigint,
    assigned_at timestamp with time zone,
    assigned_by bigint,
    supplier_id bigint,
    vat_percentage numeric(5,2),
    po_campus text,
    po_delivery_location text,
    po_requesting_office text,
    po_requesting_office_title text,
    po_contact_phone text,
    po_supply_days integer,
    po_delivery_deadline date,
    po_payment_terms text,
    po_items jsonb,
    voucher_id bigint
);


--
-- Name: urgent_procurements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.urgent_procurements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: urgent_procurements_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.urgent_procurements_id_seq OWNED BY public.urgent_procurements.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    full_name text NOT NULL,
    email text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL,
    department text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    faculty text,
    premises text,
    location text,
    status character varying(20) DEFAULT 'pending'::character varying,
    is_admin boolean DEFAULT false,
    must_change_password boolean DEFAULT false NOT NULL,
    password_changed_at timestamp with time zone
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: voucher_object_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.voucher_object_codes (
    id bigint NOT NULL,
    code text NOT NULL,
    description text,
    voucher_type text,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone
);


--
-- Name: voucher_object_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.voucher_object_codes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: voucher_object_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.voucher_object_codes_id_seq OWNED BY public.voucher_object_codes.id;


--
-- Name: workflow_routes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_routes (
    id bigint NOT NULL,
    requester_id bigint,
    approver_role character varying(100) NOT NULL,
    approver_id bigint,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);


--
-- Name: workflow_routes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.workflow_routes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: workflow_routes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.workflow_routes_id_seq OWNED BY public.workflow_routes.id;


--
-- Name: admin_audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log ALTER COLUMN id SET DEFAULT nextval('public.admin_audit_log_id_seq'::regclass);


--
-- Name: admin_reminders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_reminders ALTER COLUMN id SET DEFAULT nextval('public.admin_reminders_id_seq'::regclass);


--
-- Name: approvals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals ALTER COLUMN id SET DEFAULT nextval('public.approvals_id_seq'::regclass);


--
-- Name: backup_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_requests ALTER COLUMN id SET DEFAULT nextval('public.backup_requests_id_seq'::regclass);


--
-- Name: backup_runs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_runs ALTER COLUMN id SET DEFAULT nextval('public.backup_runs_id_seq'::regclass);


--
-- Name: category_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.category_items ALTER COLUMN id SET DEFAULT nextval('public.category_items_id_seq'::regclass);


--
-- Name: committee_approvals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_approvals ALTER COLUMN id SET DEFAULT nextval('public.committee_approvals_id_seq'::regclass);


--
-- Name: committee_member_decisions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_member_decisions ALTER COLUMN id SET DEFAULT nextval('public.committee_member_decisions_id_seq'::regclass);


--
-- Name: committee_reports id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_reports ALTER COLUMN id SET DEFAULT nextval('public.committee_reports_id_seq'::regclass);


--
-- Name: custom_workflow_steps id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflow_steps ALTER COLUMN id SET DEFAULT nextval('public.custom_workflow_steps_id_seq'::regclass);


--
-- Name: custom_workflows id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflows ALTER COLUMN id SET DEFAULT nextval('public.custom_workflows_id_seq'::regclass);


--
-- Name: delivery_confirmations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_confirmations ALTER COLUMN id SET DEFAULT nextval('public.delivery_confirmations_id_seq'::regclass);


--
-- Name: delivery_lines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines ALTER COLUMN id SET DEFAULT nextval('public.delivery_lines_id_seq'::regclass);


--
-- Name: delivery_notes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes ALTER COLUMN id SET DEFAULT nextval('public.delivery_notes_id_seq'::regclass);


--
-- Name: delivery_receipts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts ALTER COLUMN id SET DEFAULT nextval('public.delivery_receipts_id_seq'::regclass);


--
-- Name: faculties id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculties ALTER COLUMN id SET DEFAULT nextval('public.faculties_id_seq'::regclass);


--
-- Name: faculty_departments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_departments ALTER COLUMN id SET DEFAULT nextval('public.faculty_departments_id_seq'::regclass);


--
-- Name: fund_budget_commitments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_commitments ALTER COLUMN id SET DEFAULT nextval('public.fund_budget_commitments_id_seq'::regclass);


--
-- Name: fund_budget_years id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_years ALTER COLUMN id SET DEFAULT nextval('public.fund_budget_years_id_seq'::regclass);


--
-- Name: fund_budgets id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets ALTER COLUMN id SET DEFAULT nextval('public.fund_budgets_id_seq'::regclass);


--
-- Name: item_categories id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_categories ALTER COLUMN id SET DEFAULT nextval('public.item_categories_id_seq'::regclass);


--
-- Name: item_type_approvers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_type_approvers ALTER COLUMN id SET DEFAULT nextval('public.item_type_approvers_id_seq'::regclass);


--
-- Name: item_types id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_types ALTER COLUMN id SET DEFAULT nextval('public.item_types_id_seq'::regclass);


--
-- Name: job_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_items ALTER COLUMN id SET DEFAULT nextval('public.job_items_id_seq'::regclass);


--
-- Name: job_suppliers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_suppliers ALTER COLUMN id SET DEFAULT nextval('public.job_suppliers_id_seq'::regclass);


--
-- Name: job_winners id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners ALTER COLUMN id SET DEFAULT nextval('public.job_winners_id_seq'::regclass);


--
-- Name: jobs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs ALTER COLUMN id SET DEFAULT nextval('public.jobs_id_seq'::regclass);


--
-- Name: locations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations ALTER COLUMN id SET DEFAULT nextval('public.locations_id_seq'::regclass);


--
-- Name: messages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages ALTER COLUMN id SET DEFAULT nextval('public.messages_id_seq'::regclass);


--
-- Name: mpp_allocation id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mpp_allocation ALTER COLUMN id SET DEFAULT nextval('public.mpp_allocation_id_seq'::regclass);


--
-- Name: notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN id SET DEFAULT nextval('public.notifications_id_seq'::regclass);


--
-- Name: password_reset_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests ALTER COLUMN id SET DEFAULT nextval('public.password_reset_requests_id_seq'::regclass);


--
-- Name: payment_vouchers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers ALTER COLUMN id SET DEFAULT nextval('public.payment_vouchers_id_seq'::regclass);


--
-- Name: purchase_orders id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders ALTER COLUMN id SET DEFAULT nextval('public.purchase_orders_id_seq'::regclass);


--
-- Name: purchase_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests ALTER COLUMN id SET DEFAULT nextval('public.purchase_requests_id_seq'::regclass);


--
-- Name: purchase_requests_generated id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests_generated ALTER COLUMN id SET DEFAULT nextval('public.purchase_requests_generated_id_seq'::regclass);


--
-- Name: quotation_documents id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_documents ALTER COLUMN id SET DEFAULT nextval('public.quotation_documents_id_seq'::regclass);


--
-- Name: quotation_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_requests ALTER COLUMN id SET DEFAULT nextval('public.quotation_requests_id_seq'::regclass);


--
-- Name: request_attachments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_attachments ALTER COLUMN id SET DEFAULT nextval('public.request_attachments_id_seq'::regclass);


--
-- Name: request_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_items ALTER COLUMN id SET DEFAULT nextval('public.request_items_id_seq'::regclass);


--
-- Name: request_number_configs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_number_configs ALTER COLUMN id SET DEFAULT nextval('public.request_number_configs_id_seq'::regclass);


--
-- Name: specialization_groups id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specialization_groups ALTER COLUMN id SET DEFAULT nextval('public.specialization_groups_id_seq'::regclass);


--
-- Name: specializations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specializations ALTER COLUMN id SET DEFAULT nextval('public.specializations_id_seq'::regclass);


--
-- Name: specification_feedback id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_feedback ALTER COLUMN id SET DEFAULT nextval('public.specification_feedback_id_seq'::regclass);


--
-- Name: specification_reviews id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_reviews ALTER COLUMN id SET DEFAULT nextval('public.specification_reviews_id_seq'::regclass);


--
-- Name: supplier_categories id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_categories ALTER COLUMN id SET DEFAULT nextval('public.supplier_categories_id_seq'::regclass);


--
-- Name: supplier_item_prices id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices ALTER COLUMN id SET DEFAULT nextval('public.supplier_item_prices_id_seq'::regclass);


--
-- Name: suppliers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers ALTER COLUMN id SET DEFAULT nextval('public.suppliers_id_seq'::regclass);


--
-- Name: system_roles id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_roles ALTER COLUMN id SET DEFAULT nextval('public.system_roles_id_seq'::regclass);


--
-- Name: tec_board_members id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_board_members ALTER COLUMN id SET DEFAULT nextval('public.tec_board_members_id_seq'::regclass);


--
-- Name: tec_item_decisions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions ALTER COLUMN id SET DEFAULT nextval('public.tec_item_decisions_id_seq'::regclass);


--
-- Name: tec_member_item_decisions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions ALTER COLUMN id SET DEFAULT nextval('public.tec_member_item_decisions_id_seq'::regclass);


--
-- Name: tec_schedule_decisions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_decisions ALTER COLUMN id SET DEFAULT nextval('public.tec_schedule_decisions_id_seq'::regclass);


--
-- Name: tec_schedule_members id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_members ALTER COLUMN id SET DEFAULT nextval('public.tec_schedule_members_id_seq'::regclass);


--
-- Name: tec_schedule_notifications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_notifications ALTER COLUMN id SET DEFAULT nextval('public.tec_schedule_notifications_id_seq'::regclass);


--
-- Name: tec_schedules id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules ALTER COLUMN id SET DEFAULT nextval('public.tec_schedules_id_seq'::regclass);


--
-- Name: urgent_procurement_files id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_files ALTER COLUMN id SET DEFAULT nextval('public.urgent_procurement_files_id_seq'::regclass);


--
-- Name: urgent_procurement_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items ALTER COLUMN id SET DEFAULT nextval('public.urgent_procurement_items_id_seq'::regclass);


--
-- Name: urgent_procurements id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements ALTER COLUMN id SET DEFAULT nextval('public.urgent_procurements_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: voucher_object_codes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.voucher_object_codes ALTER COLUMN id SET DEFAULT nextval('public.voucher_object_codes_id_seq'::regclass);


--
-- Name: workflow_routes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_routes ALTER COLUMN id SET DEFAULT nextval('public.workflow_routes_id_seq'::regclass);


--
-- Name: admin_audit_log admin_audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_pkey PRIMARY KEY (id);


--
-- Name: admin_reminders admin_reminders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_reminders
    ADD CONSTRAINT admin_reminders_pkey PRIMARY KEY (id);


--
-- Name: approvals approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_pkey PRIMARY KEY (id);


--
-- Name: approvals approvals_purchase_request_id_approver_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_purchase_request_id_approver_id_key UNIQUE (purchase_request_id, approver_id);


--
-- Name: backup_requests backup_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_requests
    ADD CONSTRAINT backup_requests_pkey PRIMARY KEY (id);


--
-- Name: backup_runs backup_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_runs
    ADD CONSTRAINT backup_runs_pkey PRIMARY KEY (id);


--
-- Name: backup_settings backup_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_settings
    ADD CONSTRAINT backup_settings_pkey PRIMARY KEY (id);


--
-- Name: category_items category_items_category_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.category_items
    ADD CONSTRAINT category_items_category_id_name_key UNIQUE (category_id, name);


--
-- Name: category_items category_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.category_items
    ADD CONSTRAINT category_items_pkey PRIMARY KEY (id);


--
-- Name: committee_approvals committee_approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_approvals
    ADD CONSTRAINT committee_approvals_pkey PRIMARY KEY (id);


--
-- Name: committee_member_decisions committee_member_decisions_committee_approval_id_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_member_decisions
    ADD CONSTRAINT committee_member_decisions_committee_approval_id_user_id_key UNIQUE (committee_approval_id, user_id);


--
-- Name: committee_member_decisions committee_member_decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_member_decisions
    ADD CONSTRAINT committee_member_decisions_pkey PRIMARY KEY (id);


--
-- Name: committee_reports committee_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_reports
    ADD CONSTRAINT committee_reports_pkey PRIMARY KEY (id);


--
-- Name: custom_workflow_steps custom_workflow_steps_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflow_steps
    ADD CONSTRAINT custom_workflow_steps_pkey PRIMARY KEY (id);


--
-- Name: custom_workflow_steps custom_workflow_steps_workflow_id_step_order_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflow_steps
    ADD CONSTRAINT custom_workflow_steps_workflow_id_step_order_key UNIQUE (workflow_id, step_order);


--
-- Name: custom_workflows custom_workflows_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflows
    ADD CONSTRAINT custom_workflows_pkey PRIMARY KEY (id);


--
-- Name: delivery_confirmations delivery_confirmations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_confirmations
    ADD CONSTRAINT delivery_confirmations_pkey PRIMARY KEY (id);


--
-- Name: delivery_confirmations delivery_confirmations_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_confirmations
    ADD CONSTRAINT delivery_confirmations_token_key UNIQUE (token);


--
-- Name: delivery_lines delivery_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_pkey PRIMARY KEY (id);


--
-- Name: delivery_lines delivery_lines_po_id_requester_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_po_id_requester_id_key UNIQUE (po_id, requester_id);


--
-- Name: delivery_lines delivery_lines_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_token_key UNIQUE (token);


--
-- Name: delivery_notes delivery_notes_note_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes
    ADD CONSTRAINT delivery_notes_note_number_key UNIQUE (note_number);


--
-- Name: delivery_notes delivery_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes
    ADD CONSTRAINT delivery_notes_pkey PRIMARY KEY (id);


--
-- Name: delivery_receipts delivery_receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts
    ADD CONSTRAINT delivery_receipts_pkey PRIMARY KEY (id);


--
-- Name: faculties faculties_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculties
    ADD CONSTRAINT faculties_name_key UNIQUE (name);


--
-- Name: faculties faculties_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculties
    ADD CONSTRAINT faculties_pkey PRIMARY KEY (id);


--
-- Name: faculty_departments faculty_departments_faculty_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_departments
    ADD CONSTRAINT faculty_departments_faculty_id_name_key UNIQUE (faculty_id, name);


--
-- Name: faculty_departments faculty_departments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_departments
    ADD CONSTRAINT faculty_departments_pkey PRIMARY KEY (id);


--
-- Name: fund_budget_commitments fund_budget_commitments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_commitments
    ADD CONSTRAINT fund_budget_commitments_pkey PRIMARY KEY (id);


--
-- Name: fund_budget_commitments fund_budget_commitments_purchase_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_commitments
    ADD CONSTRAINT fund_budget_commitments_purchase_request_id_key UNIQUE (purchase_request_id);


--
-- Name: fund_budget_members fund_budget_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_members
    ADD CONSTRAINT fund_budget_members_pkey PRIMARY KEY (budget_id, user_id);


--
-- Name: fund_budget_settings fund_budget_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_settings
    ADD CONSTRAINT fund_budget_settings_pkey PRIMARY KEY (setting_key);


--
-- Name: fund_budget_years fund_budget_years_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_years
    ADD CONSTRAINT fund_budget_years_pkey PRIMARY KEY (id);


--
-- Name: fund_budgets fund_budgets_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_pkey PRIMARY KEY (id);


--
-- Name: fund_budgets fund_budgets_year_id_funding_source_holder_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_year_id_funding_source_holder_user_id_key UNIQUE (year_id, funding_source, holder_user_id);


--
-- Name: item_categories item_categories_name_item_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_categories
    ADD CONSTRAINT item_categories_name_item_type_key UNIQUE (name, item_type);


--
-- Name: item_categories item_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_categories
    ADD CONSTRAINT item_categories_pkey PRIMARY KEY (id);


--
-- Name: item_type_approvers item_type_approvers_item_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_type_approvers
    ADD CONSTRAINT item_type_approvers_item_type_key UNIQUE (item_type);


--
-- Name: item_type_approvers item_type_approvers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_type_approvers
    ADD CONSTRAINT item_type_approvers_pkey PRIMARY KEY (id);


--
-- Name: item_types item_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_types
    ADD CONSTRAINT item_types_pkey PRIMARY KEY (id);


--
-- Name: item_types item_types_type_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.item_types
    ADD CONSTRAINT item_types_type_key_key UNIQUE (type_key);


--
-- Name: job_items job_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_items
    ADD CONSTRAINT job_items_pkey PRIMARY KEY (id);


--
-- Name: job_suppliers job_suppliers_job_id_supplier_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_suppliers
    ADD CONSTRAINT job_suppliers_job_id_supplier_id_key UNIQUE (job_id, supplier_id);


--
-- Name: job_suppliers job_suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_suppliers
    ADD CONSTRAINT job_suppliers_pkey PRIMARY KEY (id);


--
-- Name: job_winners job_winners_job_id_supplier_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners
    ADD CONSTRAINT job_winners_job_id_supplier_id_key UNIQUE (job_id, supplier_id);


--
-- Name: job_winners job_winners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners
    ADD CONSTRAINT job_winners_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_job_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_job_number_key UNIQUE (job_number);


--
-- Name: jobs jobs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_pkey PRIMARY KEY (id);


--
-- Name: jobs jobs_procurement_method_year_serial_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_procurement_method_year_serial_number_key UNIQUE (procurement_method, year, serial_number);


--
-- Name: locations locations_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_name_key UNIQUE (name);


--
-- Name: locations locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.locations
    ADD CONSTRAINT locations_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: mpp_allocation mpp_allocation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mpp_allocation
    ADD CONSTRAINT mpp_allocation_pkey PRIMARY KEY (id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);


--
-- Name: password_reset_requests password_reset_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_pkey PRIMARY KEY (id);


--
-- Name: payment_vouchers payment_vouchers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers
    ADD CONSTRAINT payment_vouchers_pkey PRIMARY KEY (id);


--
-- Name: payment_vouchers payment_vouchers_voucher_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers
    ADD CONSTRAINT payment_vouchers_voucher_number_key UNIQUE (voucher_number);


--
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);


--
-- Name: purchase_orders purchase_orders_po_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_po_number_key UNIQUE (po_number);


--
-- Name: purchase_requests_generated purchase_requests_generated_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests_generated
    ADD CONSTRAINT purchase_requests_generated_pkey PRIMARY KEY (id);


--
-- Name: purchase_requests_generated purchase_requests_generated_purchase_order_no_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests_generated
    ADD CONSTRAINT purchase_requests_generated_purchase_order_no_key UNIQUE (purchase_order_no);


--
-- Name: purchase_requests purchase_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_pkey PRIMARY KEY (id);


--
-- Name: purchase_requests purchase_requests_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_request_id_key UNIQUE (request_id);


--
-- Name: quotation_documents quotation_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_documents
    ADD CONSTRAINT quotation_documents_pkey PRIMARY KEY (id);


--
-- Name: quotation_requests quotation_requests_job_id_supplier_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_job_id_supplier_id_key UNIQUE (job_id, supplier_id);


--
-- Name: quotation_requests quotation_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_pkey PRIMARY KEY (id);


--
-- Name: repeat_orders repeat_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repeat_orders
    ADD CONSTRAINT repeat_orders_pkey PRIMARY KEY (job_id);


--
-- Name: request_attachments request_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_attachments
    ADD CONSTRAINT request_attachments_pkey PRIMARY KEY (id);


--
-- Name: request_items request_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_items
    ADD CONSTRAINT request_items_pkey PRIMARY KEY (id);


--
-- Name: request_number_configs request_number_configs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_number_configs
    ADD CONSTRAINT request_number_configs_pkey PRIMARY KEY (id);


--
-- Name: specialization_groups specialization_groups_group_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specialization_groups
    ADD CONSTRAINT specialization_groups_group_key_key UNIQUE (group_key);


--
-- Name: specialization_groups specialization_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specialization_groups
    ADD CONSTRAINT specialization_groups_pkey PRIMARY KEY (id);


--
-- Name: specializations specializations_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specializations
    ADD CONSTRAINT specializations_name_key UNIQUE (name);


--
-- Name: specializations specializations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specializations
    ADD CONSTRAINT specializations_pkey PRIMARY KEY (id);


--
-- Name: specification_feedback specification_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_feedback
    ADD CONSTRAINT specification_feedback_pkey PRIMARY KEY (id);


--
-- Name: specification_reviews specification_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_reviews
    ADD CONSTRAINT specification_reviews_pkey PRIMARY KEY (id);


--
-- Name: supplier_categories supplier_categories_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_categories
    ADD CONSTRAINT supplier_categories_name_key UNIQUE (name);


--
-- Name: supplier_categories supplier_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_categories
    ADD CONSTRAINT supplier_categories_pkey PRIMARY KEY (id);


--
-- Name: supplier_item_prices supplier_item_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices
    ADD CONSTRAINT supplier_item_prices_pkey PRIMARY KEY (id);


--
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);


--
-- Name: system_roles system_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_roles
    ADD CONSTRAINT system_roles_pkey PRIMARY KEY (id);


--
-- Name: system_roles system_roles_role_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_roles
    ADD CONSTRAINT system_roles_role_key_key UNIQUE (role_key);


--
-- Name: system_settings system_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_settings
    ADD CONSTRAINT system_settings_pkey PRIMARY KEY (setting_key);


--
-- Name: tec_board_members tec_board_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_board_members
    ADD CONSTRAINT tec_board_members_pkey PRIMARY KEY (id);


--
-- Name: tec_board_members tec_board_members_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_board_members
    ADD CONSTRAINT tec_board_members_user_id_key UNIQUE (user_id);


--
-- Name: tec_item_decisions tec_item_decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions
    ADD CONSTRAINT tec_item_decisions_pkey PRIMARY KEY (id);


--
-- Name: tec_member_item_decisions tec_member_item_decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_pkey PRIMARY KEY (id);


--
-- Name: tec_member_item_decisions tec_member_item_decisions_tec_schedule_id_tec_member_id_rou_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_tec_schedule_id_tec_member_id_rou_key UNIQUE (tec_schedule_id, tec_member_id, round, request_item_id, supplier_id);


--
-- Name: tec_schedule_decisions tec_schedule_decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_decisions
    ADD CONSTRAINT tec_schedule_decisions_pkey PRIMARY KEY (id);


--
-- Name: tec_schedule_decisions tec_schedule_decisions_tec_schedule_id_tec_member_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_decisions
    ADD CONSTRAINT tec_schedule_decisions_tec_schedule_id_tec_member_id_key UNIQUE (tec_schedule_id, tec_member_id);


--
-- Name: tec_schedule_members tec_schedule_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_members
    ADD CONSTRAINT tec_schedule_members_pkey PRIMARY KEY (id);


--
-- Name: tec_schedule_members tec_schedule_members_tec_schedule_id_tec_member_id_round_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_members
    ADD CONSTRAINT tec_schedule_members_tec_schedule_id_tec_member_id_round_key UNIQUE (tec_schedule_id, tec_member_id, round);


--
-- Name: tec_schedule_notifications tec_schedule_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_notifications
    ADD CONSTRAINT tec_schedule_notifications_pkey PRIMARY KEY (id);


--
-- Name: tec_schedules tec_schedules_job_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules
    ADD CONSTRAINT tec_schedules_job_id_key UNIQUE (job_id);


--
-- Name: tec_schedules tec_schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules
    ADD CONSTRAINT tec_schedules_pkey PRIMARY KEY (id);


--
-- Name: request_number_configs uq_request_number_configs_requester_type; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_number_configs
    ADD CONSTRAINT uq_request_number_configs_requester_type UNIQUE (requester_id, item_type);


--
-- Name: urgent_procurement_files urgent_procurement_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_files
    ADD CONSTRAINT urgent_procurement_files_pkey PRIMARY KEY (id);


--
-- Name: urgent_procurement_items urgent_procurement_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items
    ADD CONSTRAINT urgent_procurement_items_pkey PRIMARY KEY (id);


--
-- Name: urgent_procurement_items urgent_procurement_items_request_item_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items
    ADD CONSTRAINT urgent_procurement_items_request_item_id_key UNIQUE (request_item_id);


--
-- Name: urgent_procurements urgent_procurements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_pkey PRIMARY KEY (id);


--
-- Name: urgent_procurements urgent_procurements_purchase_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_purchase_request_id_key UNIQUE (purchase_request_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: voucher_object_codes voucher_object_codes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.voucher_object_codes
    ADD CONSTRAINT voucher_object_codes_code_key UNIQUE (code);


--
-- Name: voucher_object_codes voucher_object_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.voucher_object_codes
    ADD CONSTRAINT voucher_object_codes_pkey PRIMARY KEY (id);


--
-- Name: workflow_routes workflow_routes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_routes
    ADD CONSTRAINT workflow_routes_pkey PRIMARY KEY (id);


--
-- Name: workflow_routes workflow_routes_requester_id_approver_role_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_routes
    ADD CONSTRAINT workflow_routes_requester_id_approver_role_key UNIQUE (requester_id, approver_role);


--
-- Name: custom_workflows_route_uniq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX custom_workflows_route_uniq ON public.custom_workflows USING btree (requester_id, item_type, COALESCE(procurement_method, ''::text));


--
-- Name: idx_approvals_approver_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_approver_id ON public.approvals USING btree (approver_id);


--
-- Name: idx_approvals_request_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_request_id ON public.approvals USING btree (purchase_request_id);


--
-- Name: idx_approvals_request_order; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_request_order ON public.approvals USING btree (purchase_request_id, is_active, approval_order);


--
-- Name: idx_backup_runs_kind_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_backup_runs_kind_time ON public.backup_runs USING btree (kind, started_at DESC);


--
-- Name: idx_category_items_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_category_items_active ON public.category_items USING btree (is_active);


--
-- Name: idx_category_items_cat; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_category_items_cat ON public.category_items USING btree (category_id);


--
-- Name: idx_committee_approvals_report_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_approvals_report_id ON public.committee_approvals USING btree (committee_report_id);


--
-- Name: idx_committee_approvals_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_approvals_status ON public.committee_approvals USING btree (status);


--
-- Name: idx_committee_member_decisions_approval; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_member_decisions_approval ON public.committee_member_decisions USING btree (committee_approval_id);


--
-- Name: idx_committee_reports_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_committee_reports_schedule ON public.committee_reports USING btree (tec_schedule_id);


--
-- Name: idx_custom_workflows_match; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_custom_workflows_match ON public.custom_workflows USING btree (requester_id, item_type, is_active);


--
-- Name: idx_delivery_confirmations_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_confirmations_job_id ON public.delivery_confirmations USING btree (job_id);


--
-- Name: idx_delivery_confirmations_po_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_delivery_confirmations_po_id ON public.delivery_confirmations USING btree (po_id);


--
-- Name: idx_delivery_confirmations_token; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_confirmations_token ON public.delivery_confirmations USING btree (token);


--
-- Name: idx_delivery_lines_po; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_lines_po ON public.delivery_lines USING btree (po_id);


--
-- Name: idx_delivery_lines_requester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_lines_requester ON public.delivery_lines USING btree (requester_id);


--
-- Name: idx_delivery_notes_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_notes_job_id ON public.delivery_notes USING btree (job_id);


--
-- Name: idx_delivery_notes_po_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_notes_po_id ON public.delivery_notes USING btree (po_id);


--
-- Name: idx_delivery_receipts_line; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_receipts_line ON public.delivery_receipts USING btree (line_id);


--
-- Name: idx_delivery_receipts_po; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delivery_receipts_po ON public.delivery_receipts USING btree (po_id);


--
-- Name: idx_fund_budget_commitments_budget; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fund_budget_commitments_budget ON public.fund_budget_commitments USING btree (budget_id);


--
-- Name: idx_fund_budget_members_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fund_budget_members_user ON public.fund_budget_members USING btree (user_id);


--
-- Name: idx_fund_budgets_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fund_budgets_parent ON public.fund_budgets USING btree (parent_budget_id);


--
-- Name: idx_fund_budgets_year_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fund_budgets_year_source ON public.fund_budgets USING btree (year_id, funding_source);


--
-- Name: idx_item_categories_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_item_categories_active ON public.item_categories USING btree (is_active);


--
-- Name: idx_item_categories_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_item_categories_type ON public.item_categories USING btree (item_type);


--
-- Name: idx_job_items_job_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_job_items_job_request ON public.job_items USING btree (job_id, purchase_request_id);


--
-- Name: idx_messages_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_created ON public.messages USING btree (created_at);


--
-- Name: idx_messages_receiver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_receiver ON public.messages USING btree (receiver_id);


--
-- Name: idx_messages_sender; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_messages_sender ON public.messages USING btree (sender_id);


--
-- Name: idx_notifications_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_created ON public.notifications USING btree (user_id, created_at DESC);


--
-- Name: idx_notifications_user_unread; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user_unread ON public.notifications USING btree (user_id) WHERE (is_read = false);


--
-- Name: idx_password_reset_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_password_reset_requests_status ON public.password_reset_requests USING btree (status);


--
-- Name: idx_payment_vouchers_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payment_vouchers_job_id ON public.payment_vouchers USING btree (job_id);


--
-- Name: idx_payment_vouchers_po_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payment_vouchers_po_id ON public.payment_vouchers USING btree (po_id);


--
-- Name: idx_payment_vouchers_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_payment_vouchers_status ON public.payment_vouchers USING btree (status);


--
-- Name: idx_purchase_orders_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_orders_job_id ON public.purchase_orders USING btree (job_id);


--
-- Name: idx_purchase_orders_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_orders_status ON public.purchase_orders USING btree (status);


--
-- Name: idx_purchase_orders_supplier_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_orders_supplier_id ON public.purchase_orders USING btree (supplier_id);


--
-- Name: idx_purchase_requests_current_approver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_requests_current_approver ON public.purchase_requests USING btree (current_approver_id);


--
-- Name: idx_purchase_requests_generated_po_no; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_requests_generated_po_no ON public.purchase_requests_generated USING btree (purchase_order_no);


--
-- Name: idx_purchase_requests_generated_request_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_requests_generated_request_id ON public.purchase_requests_generated USING btree (request_id);


--
-- Name: idx_purchase_requests_requester_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_requests_requester_id ON public.purchase_requests USING btree (requester_id);


--
-- Name: idx_purchase_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_purchase_requests_status ON public.purchase_requests USING btree (status);


--
-- Name: idx_quotation_documents_job_supplier; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_quotation_documents_job_supplier ON public.quotation_documents USING btree (job_id, supplier_id);


--
-- Name: idx_repeat_orders_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_repeat_orders_status ON public.repeat_orders USING btree (status);


--
-- Name: idx_request_attachments_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_request_attachments_request ON public.request_attachments USING btree (purchase_request_id);


--
-- Name: idx_suppliers_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_suppliers_category ON public.suppliers USING btree (category);


--
-- Name: idx_suppliers_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_suppliers_is_active ON public.suppliers USING btree (is_active);


--
-- Name: idx_tec_board_members_is_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_board_members_is_active ON public.tec_board_members USING btree (is_active);


--
-- Name: idx_tec_board_members_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_board_members_user_id ON public.tec_board_members USING btree (user_id);


--
-- Name: idx_tec_item_decisions_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_item_decisions_schedule ON public.tec_item_decisions USING btree (tec_schedule_id);


--
-- Name: idx_tec_member_item_decisions_schedule; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_member_item_decisions_schedule ON public.tec_member_item_decisions USING btree (tec_schedule_id, round);


--
-- Name: idx_tec_schedule_members_member; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_schedule_members_member ON public.tec_schedule_members USING btree (tec_member_id);


--
-- Name: idx_tec_schedule_notifications_member; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_schedule_notifications_member ON public.tec_schedule_notifications USING btree (tec_member_id);


--
-- Name: idx_tec_schedules_job_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_schedules_job_id ON public.tec_schedules USING btree (job_id);


--
-- Name: idx_tec_schedules_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tec_schedules_status ON public.tec_schedules USING btree (tec_decision_status);


--
-- Name: idx_urgent_files_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_urgent_files_request ON public.urgent_procurement_files USING btree (purchase_request_id);


--
-- Name: request_number_configs_legacy_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX request_number_configs_legacy_key ON public.request_number_configs USING btree (faculty_code, department_code) WHERE (requester_id IS NULL);


--
-- Name: request_number_configs_requester_item_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX request_number_configs_requester_item_key ON public.request_number_configs USING btree (requester_id, item_type);


--
-- Name: request_number_configs_requester_item_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX request_number_configs_requester_item_unique ON public.request_number_configs USING btree (requester_id, item_type) WHERE (requester_id IS NOT NULL);


--
-- Name: uq_job_items_request_item; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_job_items_request_item ON public.job_items USING btree (request_item_id);


--
-- Name: uq_payment_vouchers_type_year_no; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_payment_vouchers_type_year_no ON public.payment_vouchers USING btree (voucher_type, financial_year, voucher_no) WHERE ((voucher_no IS NOT NULL) AND (voucher_type IS NOT NULL));


--
-- Name: uq_request_number_configs_global; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_request_number_configs_global ON public.request_number_configs USING btree (faculty_code, department_code) WHERE (requester_id IS NULL);


--
-- Name: uq_sip_job_supplier_item; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_sip_job_supplier_item ON public.supplier_item_prices USING btree (job_id, supplier_id, request_item_id);


--
-- Name: uq_tec_item_decision; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_tec_item_decision ON public.tec_item_decisions USING btree (tec_schedule_id, request_item_id, supplier_id);


--
-- Name: admin_audit_log admin_audit_log_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_log
    ADD CONSTRAINT admin_audit_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: admin_reminders admin_reminders_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_reminders
    ADD CONSTRAINT admin_reminders_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: approvals approvals_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES public.users(id);


--
-- Name: approvals approvals_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.approvals
    ADD CONSTRAINT approvals_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: backup_requests backup_requests_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_requests
    ADD CONSTRAINT backup_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(id);


--
-- Name: backup_settings backup_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.backup_settings
    ADD CONSTRAINT backup_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: category_items category_items_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.category_items
    ADD CONSTRAINT category_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.item_categories(id) ON DELETE CASCADE;


--
-- Name: committee_approvals committee_approvals_committee_report_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_approvals
    ADD CONSTRAINT committee_approvals_committee_report_id_fkey FOREIGN KEY (committee_report_id) REFERENCES public.committee_reports(id) ON DELETE CASCADE;


--
-- Name: committee_approvals committee_approvals_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_approvals
    ADD CONSTRAINT committee_approvals_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.users(id);


--
-- Name: committee_member_decisions committee_member_decisions_committee_approval_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_member_decisions
    ADD CONSTRAINT committee_member_decisions_committee_approval_id_fkey FOREIGN KEY (committee_approval_id) REFERENCES public.committee_approvals(id) ON DELETE CASCADE;


--
-- Name: committee_member_decisions committee_member_decisions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_member_decisions
    ADD CONSTRAINT committee_member_decisions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: committee_reports committee_reports_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.committee_reports
    ADD CONSTRAINT committee_reports_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id) ON DELETE CASCADE;


--
-- Name: custom_workflow_steps custom_workflow_steps_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflow_steps
    ADD CONSTRAINT custom_workflow_steps_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES public.users(id);


--
-- Name: custom_workflow_steps custom_workflow_steps_workflow_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflow_steps
    ADD CONSTRAINT custom_workflow_steps_workflow_id_fkey FOREIGN KEY (workflow_id) REFERENCES public.custom_workflows(id) ON DELETE CASCADE;


--
-- Name: custom_workflows custom_workflows_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.custom_workflows
    ADD CONSTRAINT custom_workflows_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id);


--
-- Name: delivery_confirmations delivery_confirmations_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_confirmations
    ADD CONSTRAINT delivery_confirmations_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: delivery_confirmations delivery_confirmations_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_confirmations
    ADD CONSTRAINT delivery_confirmations_po_id_fkey FOREIGN KEY (po_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: delivery_lines delivery_lines_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: delivery_lines delivery_lines_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_po_id_fkey FOREIGN KEY (po_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: delivery_lines delivery_lines_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_lines
    ADD CONSTRAINT delivery_lines_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id);


--
-- Name: delivery_notes delivery_notes_delivery_confirmation_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes
    ADD CONSTRAINT delivery_notes_delivery_confirmation_id_fkey FOREIGN KEY (delivery_confirmation_id) REFERENCES public.delivery_confirmations(id) ON DELETE CASCADE;


--
-- Name: delivery_notes delivery_notes_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes
    ADD CONSTRAINT delivery_notes_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: delivery_notes delivery_notes_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_notes
    ADD CONSTRAINT delivery_notes_po_id_fkey FOREIGN KEY (po_id) REFERENCES public.purchase_orders(id);


--
-- Name: delivery_receipts delivery_receipts_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts
    ADD CONSTRAINT delivery_receipts_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: delivery_receipts delivery_receipts_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts
    ADD CONSTRAINT delivery_receipts_line_id_fkey FOREIGN KEY (line_id) REFERENCES public.delivery_lines(id) ON DELETE CASCADE;


--
-- Name: delivery_receipts delivery_receipts_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts
    ADD CONSTRAINT delivery_receipts_po_id_fkey FOREIGN KEY (po_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- Name: delivery_receipts delivery_receipts_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delivery_receipts
    ADD CONSTRAINT delivery_receipts_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id);


--
-- Name: faculty_departments faculty_departments_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_departments
    ADD CONSTRAINT faculty_departments_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculties(id) ON DELETE CASCADE;


--
-- Name: fund_budget_commitments fund_budget_commitments_budget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_commitments
    ADD CONSTRAINT fund_budget_commitments_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES public.fund_budgets(id) ON DELETE RESTRICT;


--
-- Name: fund_budget_commitments fund_budget_commitments_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_commitments
    ADD CONSTRAINT fund_budget_commitments_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: fund_budget_members fund_budget_members_budget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_members
    ADD CONSTRAINT fund_budget_members_budget_id_fkey FOREIGN KEY (budget_id) REFERENCES public.fund_budgets(id) ON DELETE CASCADE;


--
-- Name: fund_budget_members fund_budget_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_members
    ADD CONSTRAINT fund_budget_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: fund_budget_settings fund_budget_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_settings
    ADD CONSTRAINT fund_budget_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: fund_budget_years fund_budget_years_closed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budget_years
    ADD CONSTRAINT fund_budget_years_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES public.users(id);


--
-- Name: fund_budgets fund_budgets_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: fund_budgets fund_budgets_holder_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_holder_user_id_fkey FOREIGN KEY (holder_user_id) REFERENCES public.users(id);


--
-- Name: fund_budgets fund_budgets_parent_budget_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_parent_budget_id_fkey FOREIGN KEY (parent_budget_id) REFERENCES public.fund_budgets(id) ON DELETE RESTRICT;


--
-- Name: fund_budgets fund_budgets_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: fund_budgets fund_budgets_year_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fund_budgets
    ADD CONSTRAINT fund_budgets_year_id_fkey FOREIGN KEY (year_id) REFERENCES public.fund_budget_years(id) ON DELETE CASCADE;


--
-- Name: job_items job_items_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_items
    ADD CONSTRAINT job_items_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: job_items job_items_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_items
    ADD CONSTRAINT job_items_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: job_items job_items_request_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_items
    ADD CONSTRAINT job_items_request_item_id_fkey FOREIGN KEY (request_item_id) REFERENCES public.request_items(id) ON DELETE CASCADE;


--
-- Name: job_suppliers job_suppliers_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_suppliers
    ADD CONSTRAINT job_suppliers_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: job_suppliers job_suppliers_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_suppliers
    ADD CONSTRAINT job_suppliers_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: job_winners job_winners_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners
    ADD CONSTRAINT job_winners_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: job_winners job_winners_selected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners
    ADD CONSTRAINT job_winners_selected_by_fkey FOREIGN KEY (selected_by) REFERENCES public.users(id);


--
-- Name: job_winners job_winners_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.job_winners
    ADD CONSTRAINT job_winners_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: jobs jobs_assigned_clerk_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_assigned_clerk_id_fkey FOREIGN KEY (assigned_clerk_id) REFERENCES public.users(id);


--
-- Name: jobs jobs_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: jobs jobs_winner_selected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_winner_selected_by_fkey FOREIGN KEY (winner_selected_by) REFERENCES public.users(id);


--
-- Name: jobs jobs_winner_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.jobs
    ADD CONSTRAINT jobs_winner_supplier_id_fkey FOREIGN KEY (winner_supplier_id) REFERENCES public.suppliers(id);


--
-- Name: messages messages_receiver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES public.users(id);


--
-- Name: messages messages_sender_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.users(id);


--
-- Name: mpp_allocation mpp_allocation_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mpp_allocation
    ADD CONSTRAINT mpp_allocation_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: password_reset_requests password_reset_requests_resolved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES public.users(id);


--
-- Name: password_reset_requests password_reset_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: payment_vouchers payment_vouchers_delivery_note_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers
    ADD CONSTRAINT payment_vouchers_delivery_note_id_fkey FOREIGN KEY (delivery_note_id) REFERENCES public.delivery_notes(id);


--
-- Name: payment_vouchers payment_vouchers_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers
    ADD CONSTRAINT payment_vouchers_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: payment_vouchers payment_vouchers_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_vouchers
    ADD CONSTRAINT payment_vouchers_po_id_fkey FOREIGN KEY (po_id) REFERENCES public.purchase_orders(id);


--
-- Name: purchase_orders purchase_orders_closed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES public.users(id);


--
-- Name: purchase_orders purchase_orders_generated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_generated_by_fkey FOREIGN KEY (generated_by) REFERENCES public.users(id);


--
-- Name: purchase_orders purchase_orders_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: purchase_requests purchase_requests_current_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_current_approver_id_fkey FOREIGN KEY (current_approver_id) REFERENCES public.users(id);


--
-- Name: purchase_requests_generated purchase_requests_generated_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests_generated
    ADD CONSTRAINT purchase_requests_generated_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.purchase_requests(id);


--
-- Name: purchase_requests purchase_requests_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id);


--
-- Name: purchase_requests purchase_requests_specification_checker_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_requests
    ADD CONSTRAINT purchase_requests_specification_checker_id_fkey FOREIGN KEY (specification_checker_id) REFERENCES public.users(id);


--
-- Name: quotation_documents quotation_documents_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_documents
    ADD CONSTRAINT quotation_documents_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: quotation_documents quotation_documents_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_documents
    ADD CONSTRAINT quotation_documents_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: quotation_requests quotation_requests_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: quotation_requests quotation_requests_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quotation_requests
    ADD CONSTRAINT quotation_requests_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: repeat_orders repeat_orders_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repeat_orders
    ADD CONSTRAINT repeat_orders_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(id);


--
-- Name: repeat_orders repeat_orders_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repeat_orders
    ADD CONSTRAINT repeat_orders_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: repeat_orders repeat_orders_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.repeat_orders
    ADD CONSTRAINT repeat_orders_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(id);


--
-- Name: request_attachments request_attachments_deleted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_attachments
    ADD CONSTRAINT request_attachments_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.users(id);


--
-- Name: request_attachments request_attachments_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_attachments
    ADD CONSTRAINT request_attachments_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: request_attachments request_attachments_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_attachments
    ADD CONSTRAINT request_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: request_items request_items_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_items
    ADD CONSTRAINT request_items_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: request_number_configs request_number_configs_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_number_configs
    ADD CONSTRAINT request_number_configs_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id);


--
-- Name: specification_feedback specification_feedback_checker_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_feedback
    ADD CONSTRAINT specification_feedback_checker_id_fkey FOREIGN KEY (checker_id) REFERENCES public.users(id);


--
-- Name: specification_feedback specification_feedback_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_feedback
    ADD CONSTRAINT specification_feedback_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: specification_reviews specification_reviews_checker_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_reviews
    ADD CONSTRAINT specification_reviews_checker_id_fkey FOREIGN KEY (checker_id) REFERENCES public.users(id);


--
-- Name: specification_reviews specification_reviews_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.specification_reviews
    ADD CONSTRAINT specification_reviews_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: supplier_item_prices supplier_item_prices_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices
    ADD CONSTRAINT supplier_item_prices_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE;


--
-- Name: supplier_item_prices supplier_item_prices_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices
    ADD CONSTRAINT supplier_item_prices_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: supplier_item_prices supplier_item_prices_request_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices
    ADD CONSTRAINT supplier_item_prices_request_item_id_fkey FOREIGN KEY (request_item_id) REFERENCES public.request_items(id) ON DELETE CASCADE;


--
-- Name: supplier_item_prices supplier_item_prices_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_item_prices
    ADD CONSTRAINT supplier_item_prices_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: system_roles system_roles_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_roles
    ADD CONSTRAINT system_roles_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculties(id);


--
-- Name: system_roles system_roles_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_roles
    ADD CONSTRAINT system_roles_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.locations(id);


--
-- Name: system_settings system_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_settings
    ADD CONSTRAINT system_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: tec_board_members tec_board_members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_board_members
    ADD CONSTRAINT tec_board_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: tec_item_decisions tec_item_decisions_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions
    ADD CONSTRAINT tec_item_decisions_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id);


--
-- Name: tec_item_decisions tec_item_decisions_request_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions
    ADD CONSTRAINT tec_item_decisions_request_item_id_fkey FOREIGN KEY (request_item_id) REFERENCES public.request_items(id) ON DELETE CASCADE;


--
-- Name: tec_item_decisions tec_item_decisions_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions
    ADD CONSTRAINT tec_item_decisions_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: tec_item_decisions tec_item_decisions_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_item_decisions
    ADD CONSTRAINT tec_item_decisions_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id) ON DELETE CASCADE;


--
-- Name: tec_member_item_decisions tec_member_item_decisions_request_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_request_item_id_fkey FOREIGN KEY (request_item_id) REFERENCES public.request_items(id) ON DELETE CASCADE;


--
-- Name: tec_member_item_decisions tec_member_item_decisions_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE CASCADE;


--
-- Name: tec_member_item_decisions tec_member_item_decisions_tec_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_tec_member_id_fkey FOREIGN KEY (tec_member_id) REFERENCES public.tec_board_members(id) ON DELETE CASCADE;


--
-- Name: tec_member_item_decisions tec_member_item_decisions_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_member_item_decisions
    ADD CONSTRAINT tec_member_item_decisions_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id) ON DELETE CASCADE;


--
-- Name: tec_schedule_decisions tec_schedule_decisions_tec_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_decisions
    ADD CONSTRAINT tec_schedule_decisions_tec_member_id_fkey FOREIGN KEY (tec_member_id) REFERENCES public.tec_board_members(id) ON DELETE CASCADE;


--
-- Name: tec_schedule_decisions tec_schedule_decisions_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_decisions
    ADD CONSTRAINT tec_schedule_decisions_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id) ON DELETE CASCADE;


--
-- Name: tec_schedule_members tec_schedule_members_tec_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_members
    ADD CONSTRAINT tec_schedule_members_tec_member_id_fkey FOREIGN KEY (tec_member_id) REFERENCES public.tec_board_members(id) ON DELETE CASCADE;


--
-- Name: tec_schedule_members tec_schedule_members_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_members
    ADD CONSTRAINT tec_schedule_members_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id) ON DELETE CASCADE;


--
-- Name: tec_schedule_notifications tec_schedule_notifications_tec_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_notifications
    ADD CONSTRAINT tec_schedule_notifications_tec_member_id_fkey FOREIGN KEY (tec_member_id) REFERENCES public.tec_board_members(id);


--
-- Name: tec_schedule_notifications tec_schedule_notifications_tec_schedule_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedule_notifications
    ADD CONSTRAINT tec_schedule_notifications_tec_schedule_id_fkey FOREIGN KEY (tec_schedule_id) REFERENCES public.tec_schedules(id);


--
-- Name: tec_schedules tec_schedules_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules
    ADD CONSTRAINT tec_schedules_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.users(id);


--
-- Name: tec_schedules tec_schedules_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules
    ADD CONSTRAINT tec_schedules_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id);


--
-- Name: tec_schedules tec_schedules_schedule_sent_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tec_schedules
    ADD CONSTRAINT tec_schedules_schedule_sent_by_fkey FOREIGN KEY (schedule_sent_by) REFERENCES public.users(id);


--
-- Name: urgent_procurement_files urgent_procurement_files_deleted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_files
    ADD CONSTRAINT urgent_procurement_files_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.users(id);


--
-- Name: urgent_procurement_files urgent_procurement_files_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_files
    ADD CONSTRAINT urgent_procurement_files_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: urgent_procurement_files urgent_procurement_files_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_files
    ADD CONSTRAINT urgent_procurement_files_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.users(id);


--
-- Name: urgent_procurement_items urgent_procurement_items_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items
    ADD CONSTRAINT urgent_procurement_items_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: urgent_procurement_items urgent_procurement_items_request_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items
    ADD CONSTRAINT urgent_procurement_items_request_item_id_fkey FOREIGN KEY (request_item_id) REFERENCES public.request_items(id) ON DELETE CASCADE;


--
-- Name: urgent_procurement_items urgent_procurement_items_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurement_items
    ADD CONSTRAINT urgent_procurement_items_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_assigned_clerk_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_assigned_clerk_id_fkey FOREIGN KEY (assigned_clerk_id) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_completed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_completed_by_fkey FOREIGN KEY (completed_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_po_generated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_po_generated_by_fkey FOREIGN KEY (po_generated_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_purchase_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_purchase_request_id_fkey FOREIGN KEY (purchase_request_id) REFERENCES public.purchase_requests(id) ON DELETE CASCADE;


--
-- Name: urgent_procurements urgent_procurements_receipt_confirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_receipt_confirmed_by_fkey FOREIGN KEY (receipt_confirmed_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_returned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_returned_by_fkey FOREIGN KEY (returned_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.users(id);


--
-- Name: urgent_procurements urgent_procurements_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.urgent_procurements
    ADD CONSTRAINT urgent_procurements_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id);


--
-- Name: voucher_object_codes voucher_object_codes_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.voucher_object_codes
    ADD CONSTRAINT voucher_object_codes_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);


--
-- Name: workflow_routes workflow_routes_approver_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_routes
    ADD CONSTRAINT workflow_routes_approver_id_fkey FOREIGN KEY (approver_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: workflow_routes workflow_routes_requester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_routes
    ADD CONSTRAINT workflow_routes_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict iWz7M8NLGdv5BAFfdBcpmNTKHKUMIrHQxQI5rUVPINX273RhMYVIEIR2UMtTiUW

