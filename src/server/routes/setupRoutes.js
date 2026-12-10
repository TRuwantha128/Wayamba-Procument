import { Router } from "../http/router.js";
import bcrypt from "bcrypt";
import { pool, query } from "../config/db.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { validatePassword } from "../utils/passwordPolicy.js";
import { rateLimit } from "../middleware/rateLimit.js";

// First-run setup: lets the person installing the system create the first
// administrator from the browser. Works only while no administrator exists.
const router = Router();

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const adminExists = async (db = { query }) => {
  const { rows } = await db.query(`SELECT 1 FROM users WHERE is_admin = true LIMIT 1`);
  return rows.length > 0;
};

const setupLimit = rateLimit({
  name: "first-run-setup",
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: "Too many setup attempts. Please try again later.",
});

router.get("/status", asyncHandler(async (_req, res) => {
  res.json({ needsSetup: !(await adminExists()) });
}));

router.post("/admin", setupLimit, asyncHandler(async (req, res) => {
  const fullName = String(req.body?.full_name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = req.body?.password;

  if (!fullName) throw new ApiError(400, "Enter the administrator's name.");
  if (!EMAIL_RE.test(email)) throw new ApiError(400, "Enter a valid email address.");
  const pwError = validatePassword(password);
  if (pwError) throw new ApiError(400, pwError);

  const hash = await bcrypt.hash(password, 10);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('first-run-setup'))`);
    if (await adminExists(client)) throw new ApiError(409, "The system is already set up. Sign in on the admin login page.");
    const taken = await client.query(`SELECT 1 FROM users WHERE LOWER(email) = $1`, [email]);
    if (taken.rowCount) throw new ApiError(409, "This email already has an account. Use a different email for the administrator.");
    const { rows } = await client.query(
      `INSERT INTO users (full_name, email, password_hash, role, faculty, department, is_admin, status)
       VALUES ($1, $2, $3, 'ADMIN', NULL, NULL, true, 'active')
       RETURNING id`,
      [fullName, email, hash],
    );
    await client.query(
      `INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
       VALUES ($1, 'FIRST_RUN_SETUP', 'user', $1, $2)`,
      [rows[0].id, JSON.stringify({ email })],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  res.status(201).json({ message: "Administrator account created. You can now sign in." });
}));

export default router;
