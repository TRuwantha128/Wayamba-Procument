import { query, pool } from "../config/db.js";

const ACCOUNT_COLUMNS = `
  a.id, a.supplier_id, a.email, a.status, a.source, a.must_change_password,
  a.company_name, a.business_reg_no, a.category, a.contact_person, a.mobile_no, a.address,
  a.rejection_reason, a.token_version, a.reviewed_at, a.last_login_at, a.created_at, a.updated_at`;

export const supplierAccountRepository = {
  async findById(id) {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, a.password_hash,
              s.name AS supplier_name, s.is_active AS supplier_active
         FROM supplier_accounts a
         LEFT JOIN suppliers s ON s.id = a.supplier_id
        WHERE a.id = $1`,
      [id],
    );
    return rows[0] || null;
  },

  async findOpenByEmail(email) {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, a.password_hash,
              s.name AS supplier_name, s.is_active AS supplier_active
         FROM supplier_accounts a
         LEFT JOIN suppliers s ON s.id = a.supplier_id
        WHERE LOWER(a.email) = LOWER($1) AND a.status <> 'rejected'
        LIMIT 1`,
      [email],
    );
    return rows[0] || null;
  },

  async findLatestRejectedByEmail(email) {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, a.password_hash
         FROM supplier_accounts a
        WHERE LOWER(a.email) = LOWER($1) AND a.status = 'rejected'
        ORDER BY a.reviewed_at DESC NULLS LAST, a.id DESC
        LIMIT 1`,
      [email],
    );
    return rows[0] || null;
  },

  async findBySupplierId(supplierId) {
    const { rows } = await query(`SELECT ${ACCOUNT_COLUMNS} FROM supplier_accounts a WHERE a.supplier_id = $1`, [supplierId]);
    return rows[0] || null;
  },

  async createLogin({ supplierId, email, passwordHash, createdBy }) {
    const { rows } = await query(
      `INSERT INTO supplier_accounts (supplier_id, email, password_hash, status, source, must_change_password, created_by, reviewed_by, reviewed_at)
       VALUES ($1, LOWER($2), $3, 'active', 'created', TRUE, $4, $4, NOW())
       RETURNING id`,
      [supplierId, email, passwordHash, createdBy],
    );
    return rows[0];
  },

  async createRegistration(r) {
    const { rows } = await query(
      `INSERT INTO supplier_accounts
         (email, password_hash, status, source, company_name, business_reg_no, category, contact_person, mobile_no, address)
       VALUES (LOWER($1), $2, 'pending', 'registered', $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [r.email, r.passwordHash, r.companyName, r.businessRegNo, r.category, r.contactPerson, r.mobileNo, r.address],
    );
    return rows[0];
  },

  async setPassword(id, passwordHash, mustChange) {
    await query(
      `UPDATE supplier_accounts
          SET password_hash = $2, must_change_password = $3, token_version = token_version + 1,
              password_changed_at = CASE WHEN $3 THEN password_changed_at ELSE NOW() END, updated_at = NOW()
        WHERE id = $1`,
      [id, passwordHash, mustChange],
    );
  },

  async setStatus(id, status, reviewerId) {
    await query(
      `UPDATE supplier_accounts
          SET status = $2, token_version = token_version + 1, reviewed_by = COALESCE($3, reviewed_by), updated_at = NOW()
        WHERE id = $1`,
      [id, status, reviewerId || null],
    );
  },

  async touchLogin(id) {
    await query(`UPDATE supplier_accounts SET last_login_at = NOW() WHERE id = $1`, [id]);
  },

  async updateContact(id, { contactPerson, mobileNo, address }) {
    await query(
      `UPDATE supplier_accounts SET contact_person = $2, mobile_no = $3, address = $4, updated_at = NOW() WHERE id = $1`,
      [id, contactPerson, mobileNo, address],
    );
  },

  // Approves a registration: either links it to an existing supplier or
  // creates the supplier from the registration details, in one transaction.
  async approveRegistration(id, reviewerId, { mode, supplierId, category }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(`SELECT * FROM supplier_accounts WHERE id = $1 FOR UPDATE`, [id]);
      const reg = rows[0];
      if (!reg) throw Object.assign(new Error("Registration not found"), { statusCode: 404 });
      if (reg.status !== "pending") throw Object.assign(new Error("This registration has already been handled"), { statusCode: 409 });

      let targetId = supplierId;
      if (mode === "link") {
        const linked = await client.query(`SELECT 1 FROM supplier_accounts WHERE supplier_id = $1`, [supplierId]);
        if (linked.rowCount) throw Object.assign(new Error("That supplier already has a portal login"), { statusCode: 409 });
        await client.query(
          `UPDATE suppliers
              SET mobile_no = COALESCE(NULLIF(mobile_no, ''), $2),
                  address = COALESCE(NULLIF(address, ''), $3),
                  updated_at = NOW()
            WHERE id = $1`,
          [supplierId, reg.mobile_no, reg.address],
        );
      } else {
        const dup = await client.query(`SELECT name FROM suppliers WHERE LOWER(email) = LOWER($1) LIMIT 1`, [reg.email]);
        if (dup.rowCount) {
          throw Object.assign(
            new Error(`A supplier with this email already exists (${dup.rows[0].name}). Use "Link to existing supplier" instead.`),
            { statusCode: 409 },
          );
        }
        const notes = [reg.contact_person && `Contact: ${reg.contact_person}`, reg.business_reg_no && `Business reg. no: ${reg.business_reg_no}`]
          .filter(Boolean).join(" · ") || null;
        const created = await client.query(
          `INSERT INTO suppliers (name, email, category, mobile_no, address, notes, is_active)
           VALUES ($1, LOWER($2), $3, $4, $5, $6, TRUE) RETURNING id`,
          [reg.company_name, reg.email, category, reg.mobile_no, reg.address, notes],
        );
        targetId = created.rows[0].id;
      }

      await client.query(
        `UPDATE supplier_accounts
            SET supplier_id = $2, status = 'active', reviewed_by = $3, reviewed_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [id, targetId, reviewerId],
      );
      await client.query("COMMIT");
      return { ...reg, supplier_id: targetId };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async reject(id, reviewerId, reason) {
    const { rows } = await query(
      `UPDATE supplier_accounts
          SET status = 'rejected', rejection_reason = $3, reviewed_by = $2, reviewed_at = NOW(),
              token_version = token_version + 1, updated_at = NOW()
        WHERE id = $1 AND status = 'pending'
        RETURNING id, email, company_name`,
      [id, reviewerId, reason],
    );
    return rows[0] || null;
  },

  async listRegistrations(status) {
    const { rows } = await query(
      `SELECT ${ACCOUNT_COLUMNS}, u.full_name AS reviewed_by_name, s.name AS supplier_name
         FROM supplier_accounts a
         LEFT JOIN users u ON u.id = a.reviewed_by
         LEFT JOIN suppliers s ON s.id = a.supplier_id
        WHERE a.source = 'registered' AND ($1::text IS NULL OR a.status = $1)
        ORDER BY a.created_at DESC
        LIMIT 200`,
      [status || null],
    );
    return rows;
  },

  // Every supplier with its portal login (if any).
  async listSupplierLogins() {
    const { rows } = await query(
      `SELECT s.id AS supplier_id, s.name, s.email AS supplier_email, s.category, s.is_active AS supplier_active,
              a.id AS account_id, a.email AS login_email, a.status, a.source, a.must_change_password,
              a.last_login_at, a.created_at AS login_created_at
         FROM suppliers s
         LEFT JOIN supplier_accounts a ON a.supplier_id = s.id
        ORDER BY s.name ASC`,
    );
    return rows;
  },

  async countPending() {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM supplier_accounts WHERE status = 'pending'`);
    return rows[0].n;
  },
};
