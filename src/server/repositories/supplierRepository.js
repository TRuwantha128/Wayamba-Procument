import { query, pool } from "../config/db.js";

export const supplierRepository = {
  // ── existing methods (unchanged) ──────────────────────────────────────────

  async create({ name, email, category }) {
    const { rows } = await query(
      `INSERT INTO suppliers (name, email, category)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, category, created_at`,
      [name, email, category],
    );
    return rows[0];
  },

  async listAll() {
    const { rows } = await query(
      `SELECT id, name, email, category, mobile_no, whatsapp_no, address, notes, is_active, created_at
       FROM suppliers
       ORDER BY created_at DESC`,
    );
    return rows;
  },

  async listByCategory(category) {
    const { rows } = await query(
      `SELECT id, name, email, category, mobile_no, whatsapp_no, address, notes, is_active, created_at
       FROM suppliers
       WHERE category = $1 AND (is_active IS NULL OR is_active = TRUE)
       ORDER BY name ASC`,
      [category],
    );
    return rows;
  },

  async attachSuppliers(jobId, supplierIds) {
    for (const supplierId of supplierIds) {
      await query(
        `INSERT INTO job_suppliers (job_id, supplier_id)
         VALUES ($1, $2)
         ON CONFLICT (job_id, supplier_id) DO NOTHING`,
        [jobId, supplierId],
      );
    }

    const { rows } = await query(
      `SELECT js.id, js.job_id, s.id AS supplier_id, s.name, s.email, s.category,
              js.quotation_received, js.quoted_price, js.submission_date, js.evaluation_result
       FROM job_suppliers js
       JOIN suppliers s ON s.id = js.supplier_id
       WHERE js.job_id = $1
       ORDER BY s.name ASC`,
      [jobId],
    );
    return rows;
  },

  async listSelectedForJob(jobId) {
    const { rows } = await query(
      `SELECT s.id, s.name, s.email, s.category,
              js.quotation_received, js.quoted_price, js.submission_date, js.evaluation_result
       FROM job_suppliers js
       JOIN suppliers s ON s.id = js.supplier_id
       WHERE js.job_id = $1
       ORDER BY s.name ASC`,
      [jobId],
    );
    return rows;
  },

  async createQuotationLetters(jobId, submissionDeadline, letterContent) {
    const suppliers = await this.listSelectedForJob(jobId);

    for (const supplier of suppliers) {
      await query(
        `INSERT INTO quotation_requests (job_id, supplier_id, letter_content, submission_deadline)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (job_id, supplier_id)
         DO UPDATE SET letter_content = EXCLUDED.letter_content,
                       submission_deadline = EXCLUDED.submission_deadline,
                       sent_at = NOW()`,
        [jobId, supplier.id, letterContent, submissionDeadline],
      );
    }

    return suppliers;
  },

  // ── new methods ───────────────────────────────────────────────────────────

  async createFull({ name, email, mobileNo, whatsappNo, category, address, notes }) {
    const { rows } = await query(
      `INSERT INTO suppliers (name, email, category, mobile_no, whatsapp_no, address, notes, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING id, name, email, category, mobile_no, whatsapp_no, address, notes, is_active, created_at`,
      [name, email, category, mobileNo, whatsappNo, address, notes],
    );
    return rows[0];
  },

  async findById(id) {
    const { rows } = await query(
      `SELECT id, name, email, category, mobile_no, whatsapp_no, address, notes, is_active, created_at
       FROM suppliers WHERE id = $1`,
      [id],
    );
    return rows[0] || null;
  },

  async findByEmail(email) {
    const { rows } = await query(
      `SELECT id, name, email FROM suppliers WHERE email = $1`,
      [email.toLowerCase()],
    );
    return rows[0] || null;
  },

  async update(supplierId, { name, email, mobileNo, whatsappNo, category, address, notes }) {
    const { rows } = await query(
      `UPDATE suppliers
       SET name        = COALESCE($1, name),
           email       = COALESCE($2, email),
           category    = COALESCE($3, category),
           mobile_no   = COALESCE($4, mobile_no),
           whatsapp_no = COALESCE($5, whatsapp_no),
           address     = COALESCE($6, address),
           notes       = COALESCE($7, notes),
           updated_at  = NOW()
       WHERE id = $8
       RETURNING id, name, email, category, mobile_no, whatsapp_no, address, notes, is_active`,
      [name, email, category, mobileNo, whatsappNo, address, notes, supplierId],
    );
    return rows[0] || null;
  },

  async setActive(supplierId, isActive) {
    const { rows } = await query(
      `UPDATE suppliers
       SET is_active = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, is_active`,
      [supplierId, isActive],
    );
    return rows[0] || null;
  },

  async deactivate(supplierId) {
    const { rows } = await query(
      `UPDATE suppliers
       SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, is_active`,
      [supplierId],
    );
    return rows[0] || null;
  },

  async countHistory(supplierId) {
    const { rows: refs } = await query(
      `SELECT c.conrelid::regclass::text AS table_name, a.attname AS column_name
         FROM pg_constraint c
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'f' AND c.confrelid = 'suppliers'::regclass
          AND c.conrelid::regclass::text NOT IN ('supplier_accounts', 'supplier_message_recipients', 'supplier_message_replies', 'supplier_quotation_submissions', 'supplier_notifications')`,
    );
    let total = 0;
    for (const r of refs) {
      const { rows } = await query(
        `SELECT COUNT(*)::int AS n FROM ${r.table_name} WHERE "${r.column_name}" = $1`,
        [supplierId],
      );
      total += rows[0].n;
    }
    return total;
  },

  async remove(supplierId) {
    const { rows } = await query(`DELETE FROM suppliers WHERE id = $1 RETURNING id, name`, [supplierId]);
    return rows[0] || null;
  },

  // ── supplier categories ───────────────────────────────────────────────────

  async listCategories() {
    const { rows } = await query(
      `SELECT c.id, c.name, c.is_active, c.created_at,
              (SELECT COUNT(*)::int FROM suppliers s WHERE s.category = c.name) AS supplier_count
         FROM supplier_categories c
        ORDER BY c.name ASC`,
    );
    return rows;
  },

  async findCategoryById(id) {
    const { rows } = await query(`SELECT id, name, is_active FROM supplier_categories WHERE id = $1`, [id]);
    return rows[0] || null;
  },

  async findCategoryByName(name) {
    const { rows } = await query(
      `SELECT id, name, is_active FROM supplier_categories WHERE LOWER(name) = LOWER($1) LIMIT 1`,
      [String(name || "").trim()],
    );
    return rows[0] || null;
  },

  async createCategory(name) {
    const { rows } = await query(
      `INSERT INTO supplier_categories (name) VALUES ($1) RETURNING id, name, is_active, created_at`,
      [name],
    );
    return rows[0];
  },

  async renameCategory(id, oldName, newName) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `UPDATE supplier_categories SET name = $2 WHERE id = $1 RETURNING id, name, is_active, created_at`,
        [id, newName],
      );
      const suppliers = await client.query(`UPDATE suppliers SET category = $2, updated_at = NOW() WHERE category = $1`, [oldName, newName]);
      const jobs = await client.query(`UPDATE jobs SET supplier_category = $2 WHERE supplier_category = $1`, [oldName, newName]);
      await client.query("COMMIT");
      return { category: rows[0], suppliersUpdated: suppliers.rowCount, jobsUpdated: jobs.rowCount };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async countCategoryUsage(name) {
    const { rows } = await query(
      `SELECT (SELECT COUNT(*)::int FROM suppliers WHERE category = $1)     AS suppliers,
              (SELECT COUNT(*)::int FROM jobs WHERE supplier_category = $1) AS jobs`,
      [name],
    );
    return rows[0];
  },

  async deleteCategory(id) {
    await query(`DELETE FROM supplier_categories WHERE id = $1`, [id]);
  },
};