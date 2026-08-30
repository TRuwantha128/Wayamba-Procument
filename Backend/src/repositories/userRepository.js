import { query } from "../config/db.js";

export const userRepository = {
  async create({ fullName, email, passwordHash, role, faculty, department }) {
    const { rows } = await query(
      `INSERT INTO users (full_name, email, password_hash, role, faculty, department, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING id, full_name, email, role, faculty, department, status, created_at`,
      [fullName, email.toLowerCase(), passwordHash, role, faculty || null, department || null],
    );
    return rows[0];
  },

  async findByEmail(email) {
    const { rows } = await query("SELECT * FROM users WHERE email = $1", [
      email.toLowerCase(),
    ]);
    return rows[0] || null;
  },

  async findById(id) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department, created_at FROM users WHERE id = $1",
      [id],
    );
    return rows[0] || null;
  },

  async findByIds(ids) {
    if (!ids || ids.length === 0) return [];
    const { rows } = await query(
      `SELECT id, role FROM users WHERE id = ANY($1::bigint[])`,
      [ids],
    );
    return rows;
  },

  async findByRole(role) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department FROM users WHERE role = $1 ORDER BY id ASC",
      [role],
    );
    return rows;
  },

  async findByRoleAndFaculty(role, faculty) {
    const { rows } = await query(
      "SELECT id, full_name, email, role, faculty, department FROM users WHERE role = $1 AND faculty = $2 ORDER BY id ASC",
      [role, faculty],
    );
    return rows;
  },

  async findByRoleAndPremises(role, premises) {
    const { rows } = await query(
      `SELECT id, full_name, email, role, faculty, department 
       FROM users 
       WHERE role = $1 AND premises = $2 
       ORDER BY id ASC`,
      [role, premises],
    );
    return rows;
  },
  async findByPermission(permissionKey, statusFilter = "active") {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.email, u.role, u.status, u.created_at
       FROM users u
       JOIN system_roles r ON r.role_key = u.role AND r.is_active = true
       WHERE r.permissions::jsonb @> $1::jsonb
       ${statusFilter ? "AND u.status = $2" : ""}
       ORDER BY u.created_at DESC`,
      statusFilter ? [JSON.stringify([permissionKey]), statusFilter] : [JSON.stringify([permissionKey])]
    );
    return rows;
  },
};