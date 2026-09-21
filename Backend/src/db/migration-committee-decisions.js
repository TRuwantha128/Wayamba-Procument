import { query } from "../config/db.js";

const tableExists = async (name) => {
  const { rows } = await query(`SELECT to_regclass($1) AS t`, [name]);
  return !!rows[0].t;
};

export const migrateCommitteeDecisions = async () => {
  if (!(await tableExists("committee_approvals"))) {
    console.log("Migration skipped: committee_decisions (committee_approvals not found)");
    return;
  }

  await query(`
    CREATE TABLE IF NOT EXISTS committee_member_decisions (
      id BIGSERIAL PRIMARY KEY,
      committee_approval_id BIGINT NOT NULL REFERENCES committee_approvals(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      decision TEXT NOT NULL CHECK (decision IN ('APPROVED','REJECTED','CLARIFICATION_REQUESTED','RECOMMEND_AMENDMENT')),
      notes TEXT,
      decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (committee_approval_id, user_id)
    )
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_committee_member_decisions_approval
      ON committee_member_decisions(committee_approval_id)
  `);

  await query(`
    ALTER TABLE committee_approvals
      ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ
  `);

  await query(`
    INSERT INTO committee_member_decisions (committee_approval_id, user_id, decision, notes, decided_at)
    SELECT ca.id, ca.decided_by, ca.decision, ca.decision_notes, COALESCE(ca.decided_at, NOW())
      FROM committee_approvals ca
     WHERE ca.decided_by IS NOT NULL
       AND ca.decision IN ('APPROVED','REJECTED','CLARIFICATION_REQUESTED','RECOMMEND_AMENDMENT')
    ON CONFLICT (committee_approval_id, user_id) DO NOTHING
  `);

  await query(`
    UPDATE committee_approvals
       SET finalized_at = decided_at
     WHERE status <> 'PENDING' AND finalized_at IS NULL
  `);
};
