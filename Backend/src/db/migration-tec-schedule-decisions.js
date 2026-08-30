import * as db from "../config/db.js";

async function migrate() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS tec_schedule_decisions (
      id SERIAL PRIMARY KEY,
      tec_schedule_id INTEGER NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
      tec_member_id INTEGER NOT NULL REFERENCES tec_board_members(id) ON DELETE CASCADE,
      decision VARCHAR(50) NOT NULL,
      notes TEXT,
      decided_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW(),
      UNIQUE (tec_schedule_id, tec_member_id)
    );
  `);
  console.log("tec_schedule_decisions table created successfully");
  process.exit(0);
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});