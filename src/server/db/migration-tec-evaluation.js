import { query } from "../config/db.js";

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

export const migrateTecEvaluation = async () => {
  if (!(await tableExists("tec_schedules")) || !(await tableExists("tec_board_members"))) {
    console.log("Migration skipped: tec_evaluation (TEC tables not found)");
    return;
  }

  await query(`ALTER TABLE tec_board_members ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`);

  await query(`
    ALTER TABLE tec_schedules
      ADD COLUMN IF NOT EXISTS round INTEGER NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS outcome JSONB
  `);

  await query(`
    DO $$
    DECLARE c record;
    BEGIN
      FOR c IN
        SELECT conname FROM pg_constraint
         WHERE conrelid = 'tec_schedules'::regclass
           AND contype = 'c'
           AND pg_get_constraintdef(oid) ILIKE '%tec_decision_status%'
           AND pg_get_constraintdef(oid) NOT ILIKE '%RETURNED%'
      LOOP
        EXECUTE format('ALTER TABLE tec_schedules DROP CONSTRAINT %I', c.conname);
      END LOOP;

      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = 'tec_schedules'::regclass
           AND contype = 'c'
           AND pg_get_constraintdef(oid) ILIKE '%RETURNED%'
      ) THEN
        ALTER TABLE tec_schedules
          ADD CONSTRAINT tec_schedules_decision_status_check
          CHECK (tec_decision_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CLARIFICATION_REQUESTED', 'RETURNED'));
      END IF;
    END $$;
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS tec_schedule_decisions (
      id BIGSERIAL PRIMARY KEY,
      tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
      tec_member_id BIGINT NOT NULL REFERENCES tec_board_members(id) ON DELETE CASCADE,
      decision VARCHAR(50) NOT NULL,
      notes TEXT,
      decided_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (tec_schedule_id, tec_member_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS tec_schedule_members (
      id BIGSERIAL PRIMARY KEY,
      tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
      tec_member_id BIGINT NOT NULL REFERENCES tec_board_members(id) ON DELETE CASCADE,
      round INTEGER NOT NULL DEFAULT 1,
      state TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (state IN ('NOT_STARTED', 'DRAFT', 'SUBMITTED')),
      remarks TEXT,
      submitted_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (tec_schedule_id, tec_member_id, round)
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_tec_schedule_members_member ON tec_schedule_members(tec_member_id)`);

  await query(`
    CREATE TABLE IF NOT EXISTS tec_member_item_decisions (
      id BIGSERIAL PRIMARY KEY,
      tec_schedule_id BIGINT NOT NULL REFERENCES tec_schedules(id) ON DELETE CASCADE,
      tec_member_id BIGINT NOT NULL REFERENCES tec_board_members(id) ON DELETE CASCADE,
      round INTEGER NOT NULL DEFAULT 1,
      request_item_id BIGINT NOT NULL REFERENCES request_items(id) ON DELETE CASCADE,
      supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      decision TEXT NOT NULL,
      remarks TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (tec_schedule_id, tec_member_id, round, request_item_id, supplier_id)
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_tec_member_item_decisions_schedule ON tec_member_item_decisions(tec_schedule_id, round)`);

  if (await tableExists("tec_schedule_notifications")) {
    await query(`
      INSERT INTO tec_schedule_members (tec_schedule_id, tec_member_id, round, state, submitted_at)
      SELECT DISTINCT ON (tsn.tec_schedule_id, tsn.tec_member_id)
             tsn.tec_schedule_id, tsn.tec_member_id, ts.round,
             CASE WHEN ts.tec_decision_status <> 'PENDING' AND tsd.id IS NOT NULL THEN 'SUBMITTED' ELSE 'NOT_STARTED' END,
             CASE WHEN ts.tec_decision_status <> 'PENDING' THEN tsd.decided_at ELSE NULL END
        FROM tec_schedule_notifications tsn
        JOIN tec_schedules ts ON ts.id = tsn.tec_schedule_id
        JOIN tec_board_members m ON m.id = tsn.tec_member_id
                                AND COALESCE(m.member_type, 'TEC_BOARD') = 'TEC_BOARD'
        LEFT JOIN tec_schedule_decisions tsd ON tsd.tec_schedule_id = tsn.tec_schedule_id
                                            AND tsd.tec_member_id = tsn.tec_member_id
      ON CONFLICT (tec_schedule_id, tec_member_id, round) DO NOTHING
    `);
  }

  if (await tableExists("system_settings")) {
    await query(
      `INSERT INTO system_settings (setting_key, setting_value, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (setting_key) DO NOTHING`,
      [
        "committee_major_threshold",
        "10000000",
        "Recommended total (Rs.) at or above which the committee report goes to the Major Procurement Committee",
      ]
    );
  }

  console.log("Migration complete: tec_evaluation");
};

export default migrateTecEvaluation;
