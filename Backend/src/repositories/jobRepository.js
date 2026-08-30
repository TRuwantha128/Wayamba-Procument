import { pool, query } from "../config/db.js";
import { buildJobNumber } from "../utils/jobNumber.js";

export const jobRepository = {
  async createWithGeneratedNumber({ purchaseRequestId, procurementMethod }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const year = new Date().getFullYear();
      const lockKey = `${procurementMethod}-${year}`;
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [lockKey]);

      const nextSerialResult = await client.query(
        `SELECT COALESCE(MAX(serial_number), 0) + 1 AS next_serial
         FROM jobs
         WHERE procurement_method = $1 AND year = $2`,
        [procurementMethod, year],
      );
      const serial = Number(nextSerialResult.rows[0].next_serial);
      const jobNumber = buildJobNumber({ method: procurementMethod, year, serial });

      const insertResult = await client.query(
        `INSERT INTO jobs (procurement_method, year, serial_number, job_number)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [procurementMethod, year, serial, jobNumber],
      );

      await client.query("COMMIT");
      return insertResult.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async createBulkJob({ purchaseRequestIds, procurementMethod, clerkId }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const year = new Date().getFullYear();
      const lockKey = `${procurementMethod}-${year}`;
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [lockKey]);

      const nextSerialResult = await client.query(
        `SELECT COALESCE(MAX(serial_number), 0) + 1 AS next_serial
         FROM jobs
         WHERE procurement_method = $1 AND year = $2`,
        [procurementMethod, year],
      );
      const serial = Number(nextSerialResult.rows[0].next_serial);
      const jobNumber = buildJobNumber({ method: procurementMethod, year, serial });

      const insertResult = await client.query(
        `INSERT INTO jobs (procurement_method, year, serial_number, job_number, assigned_clerk_id, status)
         VALUES ($1, $2, $3, $4, $5, 'CLERK_ASSIGNED')
         RETURNING *`,
        [procurementMethod, year, serial, jobNumber, clerkId],
      );
      const job = insertResult.rows[0];

      for (const requestId of purchaseRequestIds) {
        await client.query(
          `INSERT INTO job_items (job_id, purchase_request_id) VALUES ($1, $2)`,
          [job.id, requestId],
        );
        await client.query(
          `UPDATE purchase_requests SET status = 'PROCUREMENT_STARTED' WHERE id = $1`,
          [requestId],
        );
      }

      await client.query("COMMIT");
      return job;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async findById(jobId) {
    const { rows } = await query("SELECT * FROM jobs WHERE id = $1", [jobId]);
    return rows[0] || null;
  },

  async listAll() {
    const { rows } = await query(
      `SELECT
         j.*,
         u.full_name AS assigned_clerk_name,
         COALESCE(
           json_agg(
             json_build_object(
               'request_id', pr.request_id,
               'item_name', pr.item_name,
               'department', pr.department,
               'estimated_cost', pr.estimated_cost
             )
           ) FILTER (WHERE pr.id IS NOT NULL),
           '[]'
         ) AS items
       FROM jobs j
       LEFT JOIN users u ON u.id = j.assigned_clerk_id
       LEFT JOIN job_items ji ON ji.job_id = j.id
       LEFT JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
       GROUP BY j.id, u.full_name
       ORDER BY j.created_at DESC`,
    );
    return rows;
  },

  async listByClerkId(clerkId) {
    const ACTIVE_CLERK_STATUSES = [
      "CLERK_ASSIGNED",
      "METHOD_SELECTED",
      "CATEGORY_SELECTED",
      "IN_PROCUREMENT",
      "QUOTATION_EVALUATED",
    ];
    const { rows } = await query(
      `SELECT
         j.*,
         COALESCE(
           json_agg(
             json_build_object(
               'request_id', pr.request_id,
               'item_name', ri.item_name,
               'department', pr.department,
               'estimated_cost', ri.estimated_cost,
               'quantity', ri.quantity,
               'technical_specifications', ri.technical_specifications,
               'status', pr.status
             )
           ) FILTER (WHERE ri.id IS NOT NULL),
           '[]'
         ) AS items
       FROM jobs j
       LEFT JOIN job_items ji ON ji.job_id = j.id
       LEFT JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
       LEFT JOIN request_items ri ON ri.purchase_request_id = pr.id
       WHERE j.assigned_clerk_id = $1
         AND j.status = ANY($2::text[])
       GROUP BY j.id
       ORDER BY j.created_at DESC`,
      [clerkId, ACTIVE_CLERK_STATUSES],
    );
    return rows;
  },

  async findByRequestId(purchaseRequestId) {
    const { rows } = await query(
      `SELECT j.* FROM jobs j
       JOIN job_items ji ON ji.job_id = j.id
       WHERE ji.purchase_request_id = $1`,
      [purchaseRequestId],
    );
    return rows[0] || null;
  },

  async assignClerk(jobId, clerkId) {
    const { rows } = await query(
      `UPDATE jobs
       SET assigned_clerk_id = $2, status = 'CLERK_ASSIGNED'
       WHERE id = $1
       RETURNING *`,
      [jobId, clerkId],
    );
    return rows[0];
  },

  async setProcurementMethod(jobId, procurementMethod) {
    const { rows } = await query(
      `UPDATE jobs
       SET procurement_method = $2, status = 'METHOD_SELECTED'
       WHERE id = $1
       RETURNING *`,
      [jobId, procurementMethod],
    );
    return rows[0];
  },

  async setSupplierCategory(jobId, category) {
    const { rows } = await query(
      `UPDATE jobs
       SET supplier_category = $2, status = 'CATEGORY_SELECTED'
       WHERE id = $1
       RETURNING *`,
      [jobId, category],
    );
    return rows[0];
  },

  async setStatus(jobId, status) {
    const { rows } = await query(
      `UPDATE jobs SET status = $2 WHERE id = $1 RETURNING *`,
      [jobId, status],
    );
    return rows[0];
  },

  async listBySupplyBranchView() {
    const { rows } = await query(
      `SELECT j.*,
              COALESCE(
                json_agg(
                  json_build_object('request_id', pr.request_id, 'item_name', pr.item_name)
                ) FILTER (WHERE pr.id IS NOT NULL),
                '[]'
              ) AS items
       FROM jobs j
       LEFT JOIN job_items ji ON ji.job_id = j.id
       LEFT JOIN purchase_requests pr ON pr.id = ji.purchase_request_id
       GROUP BY j.id
       ORDER BY j.created_at DESC`,
    );
    return rows;
  },
};