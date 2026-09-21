import { query } from "../config/db.js";

export const migrateBackupRecovery = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS backup_runs (
      id BIGSERIAL PRIMARY KEY,
      kind TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED')),
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      finished_at TIMESTAMPTZ,
      size_bytes BIGINT,
      location TEXT,
      details TEXT,
      host TEXT
    );
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_backup_runs_kind_time ON backup_runs (kind, started_at DESC)`);

  await query(`
    CREATE TABLE IF NOT EXISTS backup_requests (
      id BIGSERIAL PRIMARY KEY,
      requested_by BIGINT REFERENCES users(id),
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'DONE', 'FAILED')),
      picked_at TIMESTAMPTZ,
      finished_at TIMESTAMPTZ,
      message TEXT
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS backup_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      daily_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      daily_time TIME NOT NULL DEFAULT '01:30',
      restore_test_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      restore_test_day SMALLINT NOT NULL DEFAULT 0 CHECK (restore_test_day BETWEEN 0 AND 6),
      restore_test_time TIME NOT NULL DEFAULT '04:00',
      timezone TEXT NOT NULL DEFAULT 'Asia/Colombo',
      updated_by BIGINT REFERENCES users(id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await query(`INSERT INTO backup_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING`);

  await query(`
    CREATE OR REPLACE VIEW backup_schedule_state AS
    WITH s AS (
      SELECT *, (NOW() AT TIME ZONE timezone) AS local_now FROM backup_settings WHERE id = 1
    ),
    slots AS (
      SELECT s.*,
        CASE WHEN date_trunc('day', local_now) + daily_time <= local_now
             THEN date_trunc('day', local_now) + daily_time
             ELSE date_trunc('day', local_now) - INTERVAL '1 day' + daily_time END AS daily_last_local,
        date_trunc('day', local_now)
          - make_interval(days => ((EXTRACT(DOW FROM local_now)::int - restore_test_day + 7) % 7))
          + restore_test_time AS test_candidate_local
      FROM s
    ),
    t AS (
      SELECT slots.*,
        CASE WHEN test_candidate_local <= local_now THEN test_candidate_local
             ELSE test_candidate_local - INTERVAL '7 days' END AS test_last_local
      FROM slots
    )
    SELECT
      t.daily_enabled, t.daily_time, t.restore_test_enabled, t.restore_test_day,
      t.restore_test_time, t.timezone, t.updated_at, t.updated_by,
      (t.daily_last_local AT TIME ZONE t.timezone) AS daily_last_slot,
      ((t.daily_last_local + INTERVAL '1 day') AT TIME ZONE t.timezone) AS daily_next_slot,
      (t.test_last_local AT TIME ZONE t.timezone) AS test_last_slot,
      ((t.test_last_local + INTERVAL '7 days') AT TIME ZONE t.timezone) AS test_next_slot,
      (
        t.daily_enabled
        AND (t.daily_last_local AT TIME ZONE t.timezone) > t.updated_at
        AND NOT EXISTS (
          SELECT 1 FROM backup_runs r
          WHERE r.kind = 'DB_DUMP' AND r.started_at >= (t.daily_last_local AT TIME ZONE t.timezone)
        )
      ) AS daily_due,
      (
        t.restore_test_enabled
        AND (t.test_last_local AT TIME ZONE t.timezone) > t.updated_at
        AND NOT EXISTS (
          SELECT 1 FROM backup_runs r
          WHERE r.kind = 'RESTORE_TEST' AND r.started_at >= (t.test_last_local AT TIME ZONE t.timezone)
        )
      ) AS test_due
    FROM t;
  `);

  await query(`
    ALTER TABLE backup_requests DROP CONSTRAINT IF EXISTS backup_requests_status_check;
    ALTER TABLE backup_requests ADD CONSTRAINT backup_requests_status_check
      CHECK (status IN ('PENDING', 'RUNNING', 'DONE', 'FAILED', 'CANCELLED'));
  `);

  for (const table of ["request_attachments", "urgent_procurement_files"]) {
    await query(`
      ALTER TABLE ${table}
        ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS deleted_by BIGINT REFERENCES users(id)
    `);
  }

  console.log("Migration complete: backup & recovery");
};

export default migrateBackupRecovery;
