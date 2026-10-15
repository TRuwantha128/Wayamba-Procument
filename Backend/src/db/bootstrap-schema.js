import fs from "fs";
import pg from "pg";
import { env } from "../config/env.js";
import { query } from "../config/db.js";

// A brand-new (empty) database is first built from baseline-schema.sql, the
// structure of a working database (create it with: npm run schema:export).
// The normal migrations then run on top. An existing database is never touched.
const BASELINE = new URL("./baseline-schema.sql", import.meta.url);

const cleanDump = (sql) =>
  sql
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("\\"))
    .filter((line) => !/^ALTER\s.+\sOWNER TO\s/i.test(line))
    .filter((line) => !/^SET transaction_timeout\b/i.test(line))
    .join("\n");

export const bootstrapSchema = async () => {
  const { rows } = await query(`SELECT to_regclass('public.users') AS t`);
  if (rows[0].t) return;

  if (!fs.existsSync(BASELINE)) {
    console.warn("Empty database and no src/db/baseline-schema.sql found. Run `npm run schema:export` on a working installation.");
    return;
  }

  const client = new pg.Client({ connectionString: env.databaseUrl });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(cleanDump(fs.readFileSync(BASELINE, "utf8")));
    await client.query("COMMIT");
    console.log("New database: tables created from baseline-schema.sql");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw new Error(`Could not create the tables from baseline-schema.sql: ${err.message}`);
  } finally {
    await client.end();
  }
};
