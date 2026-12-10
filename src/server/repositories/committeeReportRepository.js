import * as db from "../config/db.js";

export const committeeReportRepository = {
  async getScheduleInfo(scheduleId) {
    const result = await db.query(
      `SELECT ts.id, ts.job_id, ts.tec_decision_status, ts.tec_decision_notes,
              ts.decided_at, ts.decided_by,
              j.job_number, j.procurement_method,
              du.full_name as decided_by_name,
              su.full_name as requester_name, su.email as requester_email
       FROM tec_schedules ts
       JOIN jobs j ON ts.job_id = j.id
       LEFT JOIN users du ON ts.decided_by = du.id
       LEFT JOIN users su ON j.assigned_clerk_id = su.id
       WHERE ts.id = $1`,
      [scheduleId]
    );
    return result.rows[0] || null;
  },

async getItemsByJob(jobId) {
    const result = await db.query(
      `SELECT ri.id, ri.purchase_request_id, ri.item_name, ri.quantity, ri.item_description,
              (SELECT pr.request_id FROM purchase_requests pr WHERE pr.id = ri.purchase_request_id) AS request_id
       FROM job_items ji
       JOIN request_items ri ON ri.id = ji.request_item_id
       WHERE ji.job_id = $1
       ORDER BY ri.id ASC`,
      [jobId]
    );
    return result.rows;
  },

  async getTecItemDecisions(scheduleId) {
  const result = await db.query(
    `SELECT tid.purchase_request_id, tid.request_item_id, tid.supplier_id, tid.decision, tid.remarks,
            s.name as supplier_name, s.email,
            COALESCE(ri.item_name, pr.item_name) AS item_name,
            COALESCE(ri.quantity, pr.quantity) AS item_quantity,
            sip.unit_price, sip.quantity as sip_quantity, sip.total_price,
            sip.vat_percentage, sip.vat_received
     FROM tec_item_decisions tid
     JOIN suppliers s ON tid.supplier_id = s.id
     JOIN purchase_requests pr ON tid.purchase_request_id = pr.id
     LEFT JOIN request_items ri ON ri.id = tid.request_item_id
     JOIN tec_schedules ts ON tid.tec_schedule_id = ts.id
     LEFT JOIN supplier_item_prices sip
       ON sip.supplier_id = tid.supplier_id
       AND sip.request_item_id = tid.request_item_id
       AND sip.job_id = ts.job_id
     WHERE tid.tec_schedule_id = $1
     ORDER BY pr.id, tid.request_item_id, s.name`,
    [scheduleId]
  );
  return result.rows;
},
async getTecPanel(scheduleId) {
  const result = await db.query(
    `SELECT sm.round, sm.submitted_at, u.full_name, m.designation, m.department
     FROM tec_schedule_members sm
     JOIN tec_schedules ts ON ts.id = sm.tec_schedule_id AND ts.round = sm.round
     JOIN tec_board_members m ON m.id = sm.tec_member_id
     JOIN users u ON u.id = m.user_id
     WHERE sm.tec_schedule_id = $1 AND sm.state = 'SUBMITTED'
     ORDER BY u.full_name ASC`,
    [scheduleId]
  );
  return result.rows;
},
async getSupplierResponseStats(jobId) {
  const result = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE js.supplier_id IS NOT NULL) as called,
       COUNT(*) FILTER (WHERE js.quotation_received = TRUE) as responded
     FROM job_suppliers js
     WHERE js.job_id = $1`,
    [jobId]
  );
  return {
    called: parseInt(result.rows[0]?.called || 0, 10),
    responded: parseInt(result.rows[0]?.responded || 0, 10),
  };
},
  async getSuppliersByJob(jobId) {
    const result = await db.query(
      `SELECT DISTINCT s.id, s.name, s.email
       FROM suppliers s
       JOIN job_suppliers js ON js.supplier_id = s.id
       WHERE js.job_id = $1
       ORDER BY s.name`,
      [jobId]
    );
    return result.rows;
  },

  async createCommitteeReport(scheduleId, reportData) {
    const result = await db.query(
      `INSERT INTO committee_reports (tec_schedule_id, report_data, generated_at)
       VALUES ($1, $2, NOW())
       RETURNING id, tec_schedule_id, generated_at`,
      [scheduleId, JSON.stringify(reportData)]
    );
    return result.rows[0] || null;
  },
async deleteCommitteeReportById(reportId) {
    await db.query(
      `DELETE FROM committee_approvals WHERE committee_report_id = $1`,
      [reportId]
    );
    await db.query(
      `DELETE FROM committee_reports WHERE id = $1`,
      [reportId]
    );
  },
  async getCommitteeReportByScheduleId(scheduleId) {
    const result = await db.query(
      `SELECT id, tec_schedule_id, report_data, generated_at
       FROM committee_reports
       WHERE tec_schedule_id = $1
       ORDER BY generated_at DESC
       LIMIT 1`,
      [scheduleId]
    );
    return result.rows[0] || null;
  },

  async createCommitteeApproval(reportId, committeeType) {
    const result = await db.query(
      `INSERT INTO committee_approvals (committee_report_id, committee_type, status, created_at, updated_at)
       VALUES ($1, $2, 'PENDING', NOW(), NOW())
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [reportId, committeeType]
    );
    if (result.rows.length > 0) return result.rows[0];
    const existing = await db.query(
      `SELECT * FROM committee_approvals WHERE committee_report_id = $1`,
      [reportId]
    );
    return existing.rows[0] || null;
  },

  async getCommitteeApprovalByReportId(reportId) {
    const result = await db.query(
      `SELECT ca.*, u.full_name as decided_by_name
       FROM committee_approvals ca
       LEFT JOIN users u ON ca.decided_by = u.id
       WHERE ca.committee_report_id = $1
       ORDER BY ca.created_at DESC
       LIMIT 1`,
      [reportId]
    );
    return result.rows[0] || null;
  },

  async listActiveCommitteeUsers() {
    const result = await db.query(
      `SELECT u.id AS user_id, u.full_name, u.email, u.role,
              r.display_name AS role_label,
              m.member_type, m.designation, m.department
       FROM users u
       JOIN system_roles r ON r.role_key = u.role
       LEFT JOIN tec_board_members m ON m.user_id = u.id AND m.deleted_at IS NULL
       WHERE u.status = 'active'
         AND r.is_active = TRUE
         AND r.permissions::text ILIKE '%COMMITTEE_ACCESS%'
         AND (m.id IS NULL OR m.is_active = TRUE)
       ORDER BY u.full_name ASC`
    );
    return result.rows;
  },

  async upsertMemberDecision(approvalId, userId, decision, notes) {
    const result = await db.query(
      `INSERT INTO committee_member_decisions (committee_approval_id, user_id, decision, notes, decided_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (committee_approval_id, user_id)
       DO UPDATE SET decision = $3, notes = $4, decided_at = NOW()
       RETURNING *`,
      [approvalId, userId, decision, notes || null]
    );
    return result.rows[0] || null;
  },

  async getMemberDecisions(approvalId) {
    const result = await db.query(
      `SELECT cmd.user_id, cmd.decision, cmd.notes, cmd.decided_at,
              u.full_name, u.email
       FROM committee_member_decisions cmd
       JOIN users u ON u.id = cmd.user_id
       WHERE cmd.committee_approval_id = $1
       ORDER BY cmd.decided_at ASC`,
      [approvalId]
    );
    return result.rows;
  },

  async finalizeCommitteeApproval(approvalId, status, notes, userId) {
    const result = await db.query(
      `UPDATE committee_approvals
       SET decision = $2, decision_notes = $3, decided_by = $4,
           decided_at = NOW(), finalized_at = NOW(), status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [approvalId, status, notes || null, userId]
    );
    return result.rows[0] || null;
  },

  async getJobRouting(jobId) {
    const result = await db.query(
      `SELECT j.id, j.job_number, j.status, j.assigned_clerk_id,
              c.full_name AS assigned_clerk_name
       FROM jobs j
       LEFT JOIN users c ON c.id = j.assigned_clerk_id
       WHERE j.id = $1`,
      [jobId]
    );
    return result.rows[0] || null;
  },

  async returnScheduleToSupplyBranch(scheduleId, notes, userId) {
    const result = await db.query(
      `UPDATE tec_schedules
       SET tec_decision_status = 'RETURNED', tec_decision_notes = $2,
           decided_by = $3, decided_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING id, job_id, tec_decision_status`,
      [scheduleId, notes || null, userId]
    );
    return result.rows[0] || null;
  },

  async getDecidedCommitteeApprovals(committeeType) {
  const result = await db.query(
    `SELECT ca.*, cr.report_data, cr.tec_schedule_id,
            ts.job_id, j.job_number, j.procurement_method,
            cr.generated_at
     FROM committee_approvals ca
     JOIN committee_reports cr ON ca.committee_report_id = cr.id
     JOIN tec_schedules ts ON cr.tec_schedule_id = ts.id
     JOIN jobs j ON ts.job_id = j.id
     WHERE ca.committee_type = $1 AND ca.status != 'PENDING'
     ORDER BY ca.decided_at DESC`,
    [committeeType]
  );
  return result.rows;
},
async getPendingCommitteeApprovals(committeeType) {
  const result = await db.query(
    `SELECT ca.*, cr.report_data, cr.tec_schedule_id,
            ts.job_id, j.job_number, j.procurement_method,
            cr.generated_at
     FROM committee_approvals ca
     JOIN committee_reports cr ON ca.committee_report_id = cr.id
     JOIN tec_schedules ts ON cr.tec_schedule_id = ts.id
     JOIN jobs j ON ts.job_id = j.id
     WHERE ca.committee_type = $1 AND ca.status = 'PENDING'
     ORDER BY ca.created_at DESC`,
    [committeeType]
  );
  return result.rows;
},

  async getCommitteeApprovalById(approvalId) {
    const result = await db.query(
      `SELECT ca.*, cr.report_data, cr.tec_schedule_id,
              ts.job_id, j.job_number, j.procurement_method,
              cr.generated_at, cr.id as report_id
       FROM committee_approvals ca
       JOIN committee_reports cr ON ca.committee_report_id = cr.id
       JOIN tec_schedules ts ON cr.tec_schedule_id = ts.id
       JOIN jobs j ON ts.job_id = j.id
       WHERE ca.id = $1`,
      [approvalId]
    );
    return result.rows[0] || null;
  },
async updateJobStatusToCommitteeApproved(jobId) {
  const result = await db.query(
    `UPDATE jobs SET status = 'COMMITTEE_APPROVED_PENDING_PO'
     WHERE id = $1 RETURNING *`,
    [jobId]
  );
  return result.rows[0] || null;
},

// Replace with:
async getCommitteeApprovedJobs(clerkId) {
  const params = [];
  let clerkFilter = "";
  if (clerkId) {
    params.push(clerkId);
    clerkFilter = `AND j.assigned_clerk_id = $${params.length}`;
  }
  const result = await db.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (j.id)
              j.id, j.job_number, j.procurement_method, j.status,
              j.purchase_request_id, j.assigned_clerk_id,
              ca.id as approval_id, ca.committee_type,
              ca.decided_at, ca.decision_notes,
              u.full_name as decided_by_name,
              cr.report_data,
              ts.id as schedule_id
       FROM jobs j
       JOIN tec_schedules ts ON ts.job_id = j.id
       JOIN committee_reports cr ON cr.tec_schedule_id = ts.id
       JOIN committee_approvals ca ON ca.committee_report_id = cr.id
       LEFT JOIN users u ON ca.decided_by = u.id
       WHERE j.status IN ('COMMITTEE_APPROVED_PENDING_PO', 'PO_GENERATED')
         AND ca.decision = 'APPROVED'
         ${clerkFilter}
       ORDER BY j.id, ca.decided_at DESC
     ) sub
       UNION ALL
       SELECT j.id, j.job_number, j.procurement_method, j.status,
              j.purchase_request_id, j.assigned_clerk_id,
              NULL::integer AS approval_id, 'REPEAT' AS committee_type,
              ro.approved_at AS decided_at, ro.reason AS decision_notes,
              apr.full_name AS decided_by_name,
              ro.report_data,
              NULL::integer AS schedule_id
       FROM jobs j
       JOIN repeat_orders ro ON ro.job_id = j.id AND ro.status = 'APPROVED'
       LEFT JOIN users apr ON apr.id = ro.approved_by
       WHERE j.status IN ('COMMITTEE_APPROVED_PENDING_PO', 'PO_GENERATED')
         ${clerkFilter}
     ORDER BY decided_at DESC`,
    params
  );
  return result.rows;
},
async createPurchaseOrder(poData) {
  const result = await db.query(
    `INSERT INTO purchase_orders 
      (po_number, job_id, supplier_id, supplier_name, supplier_email,
       supplier_address, supplier_mobile, delivery_location, requesting_office,
       delivery_deadline, payment_terms, notes, items, total_amount,
       status, generated_by,
       university_campus, requesting_office_title, contact_phone, supply_days, vat_percentage)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'GENERATED',$15,$16,$17,$18,$19,$20)
     RETURNING *`,
    [
      poData.poNumber, poData.jobId, poData.supplierId,
      poData.supplierName, poData.supplierEmail, poData.supplierAddress,
      poData.supplierMobile || null,
      poData.deliveryLocation, poData.requestingOffice,
      poData.deliveryDeadline, poData.paymentTerms, poData.notes || null,
      JSON.stringify(poData.items), poData.totalAmount, poData.generatedBy,
      poData.universityCampus || null, poData.requestingOfficeTitle || null,
      poData.contactPhone || null, poData.supplyDays || 30,
      poData.vatPercentage ?? null,
    ]
  );
  return result.rows[0];
},

async getPurchaseOrdersByJob(jobId) {
  const result = await db.query(
    `SELECT po.*, j.job_number
     FROM purchase_orders po    JOIN jobs j ON j.id = po.job_id
     WHERE po.job_id = $1
     ORDER BY po.created_at ASC`,
    [jobId]
  );
  return result.rows;
},

async generatePoNumber(jobNumber) {
  const result = await db.query(
    `SELECT COUNT(*) FROM purchase_orders`
  );
  const count = parseInt(result.rows[0].count) + 1;
  const year = new Date().getFullYear();
  return `PO-${year}-${String(count).padStart(4, "0")}`;
},
async getCommitteeApprovedJobById(jobId) {
  const result = await db.query(
    `SELECT DISTINCT ON (j.id)
            j.id, j.job_number, j.procurement_method, j.status,
            j.purchase_request_id,
            ca.id as approval_id, ca.committee_type,
            ca.decided_at, ca.decision_notes,
            u.full_name as decided_by_name,
            cr.report_data,
            ts.id as schedule_id
     FROM jobs j
     JOIN tec_schedules ts ON ts.job_id = j.id
     JOIN committee_reports cr ON cr.tec_schedule_id = ts.id
     JOIN committee_approvals ca ON ca.committee_report_id = cr.id
     LEFT JOIN users u ON ca.decided_by = u.id
     WHERE j.id = $1
       AND ca.decision = 'APPROVED'
     ORDER BY j.id, ca.decided_at DESC`,
    [jobId]
  );
  if (result.rows[0]) return result.rows[0];
  const repeat = await db.query(
    `SELECT j.id, j.job_number, j.procurement_method, j.status, j.purchase_request_id,
            NULL::integer AS approval_id, 'REPEAT' AS committee_type,
            ro.approved_at AS decided_at, ro.reason AS decision_notes,
            apr.full_name AS decided_by_name, ro.report_data, NULL::integer AS schedule_id
       FROM jobs j
       JOIN repeat_orders ro ON ro.job_id = j.id AND ro.status = 'APPROVED'
       LEFT JOIN users apr ON apr.id = ro.approved_by
      WHERE j.id = $1`,
    [jobId]
  );
  return repeat.rows[0] || null;
},
};