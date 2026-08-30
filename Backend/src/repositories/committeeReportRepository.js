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
      `SELECT ri.id, ri.purchase_request_id, ri.item_name, ri.quantity, ri.item_description
       FROM job_items ji
       JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
       JOIN request_items ri ON ri.purchase_request_id = pr.id
       WHERE ji.job_id = $1
       ORDER BY ri.id ASC`,
      [jobId]
    );
    return result.rows;
  },

  async getTecItemDecisions(scheduleId) {
  const result = await db.query(
    `SELECT tid.purchase_request_id, tid.supplier_id, tid.decision, tid.remarks,
            s.name as supplier_name, s.email,
            pr.item_name, pr.quantity as item_quantity,
            sip.unit_price, sip.quantity as sip_quantity, sip.total_price,
            sip.vat_percentage, sip.vat_received
     FROM tec_item_decisions tid
     JOIN suppliers s ON tid.supplier_id = s.id
     JOIN purchase_requests pr ON tid.purchase_request_id = pr.id
     JOIN tec_schedules ts ON tid.tec_schedule_id = ts.id
     LEFT JOIN supplier_item_prices sip
       ON sip.supplier_id = tid.supplier_id
       AND sip.purchase_request_id = tid.purchase_request_id
       AND sip.job_id = ts.job_id
     WHERE tid.tec_schedule_id = $1
     ORDER BY pr.id, s.name`,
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

  async submitCommitteeDecision(reportId, userId, decision, notes) {
    const result = await db.query(
      `UPDATE committee_approvals
       SET decision = $1, decision_notes = $2, decided_by = $3,
           decided_at = NOW(), status = $1, updated_at = NOW()
       WHERE committee_report_id = $4
       RETURNING *`,
      [decision, notes || null, userId, reportId]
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
       status, generated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'GENERATED',$15)
     RETURNING *`,
    [
      poData.poNumber, poData.jobId, poData.supplierId,
      poData.supplierName, poData.supplierEmail, poData.supplierAddress,
      poData.supplierMobile || null,
      poData.deliveryLocation, poData.requestingOffice,
      poData.deliveryDeadline, poData.paymentTerms, poData.notes || null,
      JSON.stringify(poData.items), poData.totalAmount, poData.generatedBy,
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
  return result.rows[0] || null;
},
};