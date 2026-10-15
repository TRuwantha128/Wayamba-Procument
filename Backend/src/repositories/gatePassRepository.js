import { query, pool } from "../config/db.js";

const PASS_COLUMNS = `
  gp.id, gp.pass_number, gp.po_id, gp.job_id, gp.supplier_id,
  gp.delivery_date::text AS delivery_date, gp.valid_until::text AS valid_until,
  gp.time_window, gp.delivery_location, gp.notes, gp.status, gp.verify_code,
  gp.created_at, gp.confirmed_at, gp.return_reason, gp.returned_at, gp.cancel_reason, gp.cancelled_at,
  po.po_number, j.job_number, s.name AS supplier_name, s.email AS supplier_email,
  cu.full_name AS created_by_name, ku.full_name AS confirmed_by_name, ru.full_name AS returned_by_name`;

const PASS_JOINS = `
  FROM gate_passes gp
  JOIN purchase_orders po ON po.id = gp.po_id
  JOIN jobs j ON j.id = gp.job_id
  JOIN suppliers s ON s.id = gp.supplier_id
  LEFT JOIN users cu ON cu.id = gp.created_by
  LEFT JOIN users ku ON ku.id = gp.confirmed_by
  LEFT JOIN users ru ON ru.id = gp.returned_by`;

const withVehicles = async (passes) => {
  if (!passes.length) return passes;
  const { rows } = await query(
    `SELECT id, gate_pass_id, vehicle_number, vehicle_type, driver_name, driver_nic, driver_mobile, entered_at, exited_at,
            entered_gate, entered_guard, exited_gate, exited_guard
       FROM gate_pass_vehicles WHERE gate_pass_id = ANY($1::bigint[]) ORDER BY id`,
    [passes.map((p) => p.id)],
  );
  return passes.map((p) => ({ ...p, vehicles: rows.filter((v) => String(v.gate_pass_id) === String(p.id)) }));
};

export const gatePassRepository = {
  async findPo(poId) {
    const { rows } = await query(
      `SELECT po.id, po.po_number, po.job_id, po.supplier_id, po.supplier_name, po.delivery_location,
              po.delivery_deadline::text AS delivery_deadline, po.items, po.short_closed, j.job_number, j.assigned_clerk_id
         FROM purchase_orders po JOIN jobs j ON j.id = po.job_id
        WHERE po.id = $1`,
      [poId],
    );
    return rows[0] || null;
  },

  async create(pass, vehicles) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('gate-pass-number'))`);
      const year = new Date().getFullYear();
      const { rows: seq } = await client.query(
        `SELECT COALESCE(MAX(NULLIF(split_part(pass_number, '/', 3), '')::int), 0) + 1 AS n FROM gate_passes WHERE pass_number LIKE $1`,
        [`GP/${year}/%`],
      );
      const passNumber = `GP/${year}/${String(seq[0].n).padStart(4, "0")}`;
      const { rows } = await client.query(
        `INSERT INTO gate_passes
           (pass_number, po_id, job_id, supplier_id, delivery_date, valid_until, time_window, delivery_location, notes,
            status, qr_token, verify_code, created_by, confirmed_by, confirmed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
                 CASE WHEN $10 = 'CONFIRMED' THEN $13::bigint END,
                 CASE WHEN $10 = 'CONFIRMED' THEN NOW() END)
         RETURNING id`,
        [passNumber, pass.poId, pass.jobId, pass.supplierId, pass.deliveryDate, pass.validUntil, pass.timeWindow,
          pass.deliveryLocation, pass.notes, pass.status, pass.qrToken, pass.verifyCode, pass.createdBy],
      );
      for (const v of vehicles) {
        await client.query(
          `INSERT INTO gate_pass_vehicles (gate_pass_id, vehicle_number, vehicle_type, driver_name, driver_nic, driver_mobile)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [rows[0].id, v.vehicleNumber, v.vehicleType, v.driverName, v.driverNic, v.driverMobile],
        );
      }
      await client.query("COMMIT");
      return { id: rows[0].id, pass_number: passNumber };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async replaceDetails(id, pass, vehicles) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE gate_passes
            SET delivery_date = $2, valid_until = $3, time_window = $4, notes = $5, status = $6,
                return_reason = NULL, returned_by = NULL, returned_at = NULL,
                confirmed_by = CASE WHEN $6 = 'CONFIRMED' THEN $7::bigint END,
                confirmed_at = CASE WHEN $6 = 'CONFIRMED' THEN NOW() END,
                updated_at = NOW()
          WHERE id = $1`,
        [id, pass.deliveryDate, pass.validUntil, pass.timeWindow, pass.notes, pass.status, pass.userId],
      );
      await client.query(`DELETE FROM gate_pass_vehicles WHERE gate_pass_id = $1`, [id]);
      for (const v of vehicles) {
        await client.query(
          `INSERT INTO gate_pass_vehicles (gate_pass_id, vehicle_number, vehicle_type, driver_name, driver_nic, driver_mobile)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, v.vehicleNumber, v.vehicleType, v.driverName, v.driverNic, v.driverMobile],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  },

  async findById(id) {
    const { rows } = await query(`SELECT ${PASS_COLUMNS}, gp.qr_token, gp.created_by ${PASS_JOINS} WHERE gp.id = $1`, [id]);
    return (await withVehicles(rows))[0] || null;
  },

  async listForPo(poId) {
    const { rows } = await query(`SELECT ${PASS_COLUMNS} ${PASS_JOINS} WHERE gp.po_id = $1 ORDER BY gp.created_at DESC`, [poId]);
    return withVehicles(rows);
  },

  async list({ status } = {}) {
    const { rows } = await query(
      `SELECT ${PASS_COLUMNS} ${PASS_JOINS}
        WHERE ($1::text IS NULL OR gp.status = $1)
        ORDER BY CASE WHEN gp.status = 'PENDING' THEN 0 ELSE 1 END, gp.delivery_date DESC, gp.id DESC
        LIMIT 300`,
      [status || null],
    );
    return withVehicles(rows);
  },

  async listForSupplier(supplierId) {
    const { rows } = await query(
      `SELECT ${PASS_COLUMNS}, gp.qr_token ${PASS_JOINS}
        WHERE gp.supplier_id = $1 AND (gp.status = 'CONFIRMED' OR (gp.status = 'CANCELLED' AND gp.confirmed_at IS NOT NULL))
        ORDER BY gp.delivery_date DESC, gp.id DESC
        LIMIT 200`,
      [supplierId],
    );
    return withVehicles(rows);
  },

  async setStatus(id, status, { userId, reason } = {}) {
    const sets = {
      CONFIRMED: `confirmed_by = $3, confirmed_at = NOW(), return_reason = NULL`,
      RETURNED: `returned_by = $3, returned_at = NOW(), return_reason = $4`,
      CANCELLED: `cancelled_by = $3, cancelled_at = NOW(), cancel_reason = $4`,
    };
    const { rows } = await query(
      `UPDATE gate_passes SET status = $2, ${sets[status]}, updated_at = NOW() WHERE id = $1 RETURNING id`,
      [id, status, userId || null, reason || null].slice(0, status === "CONFIRMED" ? 3 : 4),
    );
    return rows[0] || null;
  },

  async countPending() {
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM gate_passes WHERE status = 'PENDING'`);
    return rows[0].n;
  },
};
