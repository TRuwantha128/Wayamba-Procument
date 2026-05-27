export const up = async (db) => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS committee_reports (
      id SERIAL PRIMARY KEY,
      tec_schedule_id INTEGER NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
      report_data JSONB NOT NULL,
      generated_at TIMESTAMP NOT NULL DEFAULT NOW(),
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_committee_reports_schedule ON committee_reports(tec_schedule_id);
  `);
};

export const down = async (db) => {
  await db.query(`
    DROP INDEX IF EXISTS idx_committee_reports_schedule;
    DROP TABLE IF EXISTS committee_reports;
  `);
};
