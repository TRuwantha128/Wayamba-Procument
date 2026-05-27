import bcrypt from "bcrypt";
import { query } from "./src/config/db.js";

const hash = await bcrypt.hash("Admin@1234", 10);

await query(
  `INSERT INTO users (full_name, email, password_hash, role, faculty, department, is_admin, status)
   VALUES ($1, $2, $3, 'ADMIN', NULL, NULL, true, 'active')
   ON CONFLICT (email) DO UPDATE SET is_admin = true, status = 'active', password_hash = $3`,
  ["System Administrator", "admin@wusl.ac.lk", hash]
);

console.log("✅ Admin created");
process.exit(0);