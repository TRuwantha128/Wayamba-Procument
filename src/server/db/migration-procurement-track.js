import { query } from "../config/db.js";

/**
 * Foundation for the urgent-procurement track.
 *
 * The routing conditions live in the database rather than in requestService,
 * so an administrator can define "urgent single quotation under LKR 200,000
 * goes Dean -> VC -> back to requester -> Dean -> VC" without a code change,
 * and can change the threshold or the final stage later.
 *
 * Every column added here is nullable or defaulted, so existing workflow rows
 * keep matching exactly as before: NULL condition means "any".
 */
export const migrateProcurementTrack = async () => {
  // ── What the requester chose ──────────────────────────────────────────
  await query(`
    ALTER TABLE purchase_requests
      ADD COLUMN IF NOT EXISTS procurement_method TEXT,
      ADD COLUMN IF NOT EXISTS urgency_justification TEXT
  `);

  // Existing rows predate the choice; treat them as the standard track.
  await query(`
    UPDATE purchase_requests
    SET procurement_method = 'STANDARD'
    WHERE procurement_method IS NULL
  `);

  // ── Conditions on a workflow route ────────────────────────────────────
  await query(`
    ALTER TABLE custom_workflows
      ADD COLUMN IF NOT EXISTS procurement_method TEXT,
      ADD COLUMN IF NOT EXISTS min_cost NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS max_cost NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS terminal_stage TEXT NOT NULL DEFAULT 'SUPPLY_BRANCH',
      ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0
  `);

  // ── Step kind ─────────────────────────────────────────────────────────
  // APPROVAL         - an approver decides
  // REQUESTER_ACTION - the request goes back to whoever submitted it so they
  //                    can supply something (the single quotation) before the
  //                    chain continues. Not a decision, so it records no
  //                    approve/reject.
  await query(`
    ALTER TABLE custom_workflow_steps
      ADD COLUMN IF NOT EXISTS step_type TEXT NOT NULL DEFAULT 'APPROVAL',
      ADD COLUMN IF NOT EXISTS step_label TEXT
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_custom_workflows_match
      ON custom_workflows (requester_id, item_type, is_active)
  `);

  // The original UNIQUE (requester_id, item_type) allowed a requester only one
  // route per item type, which makes a standard route and an urgent route
  // mutually exclusive. Widen it to include the track. COALESCE keeps NULL
  // (= "any track") as a single distinct slot rather than many.
  await query(`
    DO $$
    DECLARE c text;
    BEGIN
      SELECT conname INTO c
      FROM pg_constraint
      WHERE conrelid = 'custom_workflows'::regclass
        AND contype = 'u'
        AND pg_get_constraintdef(oid) LIKE '%requester_id%item_type%'
        AND pg_get_constraintdef(oid) NOT LIKE '%procurement_method%'
      LIMIT 1;

      IF c IS NOT NULL THEN
        EXECUTE format('ALTER TABLE custom_workflows DROP CONSTRAINT %I', c);
      END IF;
    END $$;
  `);

  // An urgent route covers every item type for that requester: there is only
  // one urgent path, unlike the standard route which is split IT / Non-IT.
  // NULL item_type therefore means "all types" and must be allowed.
  await query(`ALTER TABLE custom_workflows ALTER COLUMN item_type DROP NOT NULL`);

  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS custom_workflows_route_uniq
      ON custom_workflows (
        requester_id,
        COALESCE(item_type, '*'),
        COALESCE(procurement_method, '')
      )
  `);

  console.log("Migration complete: procurement track + conditional routing");
};

export default migrateProcurementTrack;
