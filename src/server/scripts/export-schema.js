// Saves the structure (tables, columns, indexes - no data) of this database to
// src/db/baseline-schema.sql. A new installation builds its empty database
// from that file. Run again whenever tables are added by hand:
//   npm run schema:export
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { env } from "../src/config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, "../src/db/baseline-schema.sql");

const findPgDump = () => {
  if (process.env.PG_DUMP) return process.env.PG_DUMP;
  if (process.platform === "win32") {
    const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean);
    for (const root of roots) {
      const base = path.join(root, "PostgreSQL");
      if (!fs.existsSync(base)) continue;
      const versions = fs.readdirSync(base).filter((v) => /^\d+(\.\d+)?$/.test(v)).sort((a, b) => parseFloat(b) - parseFloat(a));
      for (const v of versions) {
        const exe = path.join(base, v, "bin", "pg_dump.exe");
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return "pg_dump";
};

const pgDump = findPgDump();
const result = spawnSync(
  pgDump,
  ["--schema-only", "--no-owner", "--no-privileges", "--file", OUT, "--dbname", env.databaseUrl],
  { stdio: "inherit" },
);

if (result.error) {
  console.error(`Could not run pg_dump (${pgDump}): ${result.error.message}`);
  console.error("Install the PostgreSQL client tools, or set PG_DUMP to the full path of pg_dump.");
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status || 1);

console.log(`Saved database structure to ${path.relative(process.cwd(), OUT)}`);
process.exit(0);
